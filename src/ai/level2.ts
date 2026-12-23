/**
 * CPU レベル2．
 *
 * 選べる行動ごとに，その後の点数の増減の期待値を大まかに見積もり，最も大きいものを選ぶ．
 *   期待値 = max(攻め, 降り) - 今捨てる牌で放銃する損失
 *   攻め   = 和了の見込み × 点数 - この先に危険な牌を捨て続ける損失
 *   降り   = 0(安全な牌だけを捨て，和了を諦める)
 * この比較から，押し引き，鳴き，リーチの判断がまとめて決まる．
 */
import { isClosed, waitsOf } from '../core/agari.ts';
import { acceptance, kokushiShanten, shanten } from '../core/shanten.ts';
import { countKinds, KIND_COUNT, kindOf, suitOf, type Kind, type TileId } from '../core/tiles.ts';
import type { Action, PlayerView, TableMeld } from '../engine/public.ts';
import type { Agent } from './agent.ts';
import { dangerOf, threatsIn, type Threat } from './danger.ts';
import { distinctDiscards, tileWorth, visibleCounts } from './efficiency.ts';
import { estimateValue, tableBonus, waitValues } from './value.ts';

/** 向聴数ごとの，標準的な受け入れ枚数．先の段階の速さを見積もるのに使う */
const TYPICAL_ACCEPTS = [5.5, 17, 28, 40, 50, 58, 64];
/** 1巡のうちに他家からロンできる割合の，自分のツモに対する比．リーチすると警戒されて減る */
const RON_FACTOR = { dama: 0.9, riichi: 0.5, open: 0.8 };
/** 流局時にテンパイしていることの価値(ノーテン罰符のやり取りの目安) */
const TENPAI_BONUS = 1200;
const RIICHI_COST = 1000;

/** 打ち筋を決める係数．自動対局で調整した */
export interface Style {
  /** 攻めるときに，先の危険牌の損失を何巡分見込むか．テンパイ前は途中で降りられるので小さい */
  readonly pushTurnsTenpai: number;
  readonly pushTurnsEarly: number;
  /** リーチ後は降りられないので大きい */
  readonly pushTurnsRiichi: number;
  /** 自分の和了で防げる，相手の和了による損失の割合 */
  readonly prevention: number;
  /** 鳴きによって手が進む速さの倍率 */
  readonly callSpeed: number;
  /** 鳴くには，見送るより少なくともこれだけ期待値が高いことを求める */
  readonly callMargin: number;
  /** 向聴数を1つ戻す打牌の評価の割引 */
  readonly detour: number;
}

export const DEFAULT_STYLE: Style = {
  pushTurnsTenpai: 3, pushTurnsEarly: 1.5, pushTurnsRiichi: 4, prevention: 0.6, callSpeed: 1.6, callMargin: 150, detour: 0.5,
};

/** 1回の判断の間，変わらない情報 */
interface Situation {
  readonly style: Style;
  readonly view: PlayerView;
  readonly unseen: readonly number[];
  readonly unseenTotal: number;
  readonly threats: readonly Threat[];
  /** 残りのツモ回数 */
  readonly turns: number;
  /** 1巡の間に，他家の和了などで局が終わらない見込み */
  readonly survival: number;
  /** 引いた牌をそのまま捨てるときの，平均の損失 */
  readonly drawDanger: number;
  /** 自分が和了したときの上乗せ: 供託，本場，防げる損失 */
  readonly winBonus: number;
}

function analyze(view: PlayerView, style: Style): Situation {
  const unseen = visibleCounts(view).map((n) => 4 - n);
  const unseenTotal = unseen.reduce((a, b) => a + b, 0);
  const threats = threatsIn(view, unseen);
  const pressure = threats.reduce((n, t) => n + t.tenpai, 0);
  let drawDanger = 0;
  for (let k = 0; k < KIND_COUNT; k++) drawDanger += (unseen[k] / unseenTotal) * dangerOf(threats, k);
  return {
    style, view, unseen, unseenTotal, threats, drawDanger,
    winBonus: tableBonus(view) + style.prevention * threats.reduce((n, t) => n + t.tenpai * t.loss, 0),
    turns: Math.floor(view.wallRemaining / 4),
    survival: Math.max(0.7, 0.98 - 0.05 * pressure),
  };
}

/** 打牌後の手(3n+1枚)で和了を目指したときの期待値．降りた場合は含めない */
function attackValue(s: Situation, hand: readonly TileId[], melds: readonly TableMeld[], known?: { shanten: number }): number {
  const counts = countKinds(hand);
  const n = known?.shanten ?? shanten(counts, melds.length);
  if (n === 0) {
    const waits = waitsOf(hand, melds);
    if (waits.length > 0) return tenpaiValue(s, hand, melds, waits, false);
  }
  const stage = Math.max(1, n);
  const kinds = acceptance(counts, melds.length);
  const accepts = kinds.reduce((sum, k) => sum + s.unseen[k], 0);
  const closed = isClosed(melds);
  const speed = closed ? 1 : s.style.callSpeed;

  // 各段階(向聴数)にいる見込みを，1巡ずつ更新する
  const at = new Array<number>(stage + 1).fill(0);
  at[stage] = 1;
  let win = 0;
  for (let turn = 0; turn < s.turns; turn++) {
    for (let i = 0; i <= stage; i++) {
      const tiles = i === stage ? accepts : TYPICAL_ACCEPTS[Math.min(i, 6)];
      const factor = i === 0 ? 1 + (closed ? RON_FACTOR.riichi : RON_FACTOR.open) : speed;
      const moved = at[i] * Math.min(0.9, (tiles / s.unseenTotal) * factor);
      at[i] -= moved;
      if (i === 0) win += moved;
      else at[i - 1] += moved;
    }
    for (let i = 0; i <= stage; i++) at[i] *= s.survival;
  }
  const value = estimateValue(s.view, hand, melds, n, s.unseen);
  const gain = value > 0 ? win * (value + s.winBonus) : 0; // 役の見込みがなければ和了できない
  return gain + at[0] * TENPAI_BONUS - pushCost(s, s.style.pushTurnsEarly);
}

/** 攻め続ける間に，引いた危険牌を捨てて失う点 */
const pushCost = (s: Situation, turns: number): number => s.drawDanger * Math.min(s.turns, turns);

function tenpaiValue(
  s: Situation, hand: readonly TileId[], melds: readonly TableMeld[], waits: readonly Kind[], riichi: boolean, discard?: TileId,
): number {
  const river = [...s.view.players[s.view.seat].river.map((d) => d.tile), ...(discard === undefined ? [] : [discard])].map(kindOf);
  const furiten = waits.some((k) => river.includes(k));
  const closed = isClosed(melds);
  const ronFactor = furiten ? 0 : riichi ? RON_FACTOR.riichi : closed ? RON_FACTOR.dama : RON_FACTOR.open;

  let hazard = 0; // 1巡で和了する見込み
  let weighted = 0;
  for (const w of waitValues(s.view, hand, melds, waits, s.unseen, riichi)) {
    const draw = w.left / s.unseenTotal;
    const ron = w.ron > 0 ? draw * ronFactor : 0;
    const tsumo = w.tsumo > 0 ? draw : 0;
    hazard += ron + tsumo;
    weighted += ron * w.ron + tsumo * w.tsumo;
  }
  let alive = 1;
  let win = 0;
  for (let turn = 0; turn < s.turns; turn++) {
    win += alive * hazard;
    alive *= (1 - hazard) * s.survival;
  }
  const value = hazard > 0 ? weighted / hazard + s.winBonus : 0;
  const result = win * value + alive * TENPAI_BONUS;
  // リーチすると降りられないので，最後まで危険牌を捨てる損失を見込む
  return riichi
    ? result - RIICHI_COST * (1 - win) - pushCost(s, s.style.pushTurnsRiichi)
    : result - pushCost(s, s.style.pushTurnsTenpai);
}

interface Candidate {
  readonly action: Action;
  readonly value: number;
}
const best = (list: readonly Candidate[]): Candidate => list.reduce((a, b) => (b.value > a.value ? b : a));

/** 打牌とリーチの候補を評価する．melds を渡すと，鳴いた後の手として評価する */
function discardCandidates(
  s: Situation, hand: readonly TileId[], melds: readonly TableMeld[], tiles: readonly TileId[], riichiTiles: readonly TileId[],
): Candidate[] {
  const options = distinctDiscards(tiles).map((tile) => {
    const rest = hand.filter((t) => t !== tile);
    return { tile, rest, shanten: shanten(countKinds(rest), melds.length) };
  });
  const lowest = Math.min(...options.map((o) => o.shanten));

  const attackOf = ({ tile, rest, shanten: n }: (typeof options)[number]): number => {
    const waits = n === 0 ? waitsOf(rest, melds) : [];
    return waits.length > 0 ? tenpaiValue(s, rest, melds, waits, false, tile) : attackValue(s, rest, melds, { shanten: n });
  };
  // 先の段階の速さは標準値で見積もるので，向聴数を戻した手は実際より速く見える．
  // 戻る打牌(危険牌を避ける回し打ち)の評価は，戻らない攻めの最高値を基準に割り引く．
  const attacks = new Map(options.filter((o) => o.shanten === lowest).map((o) => [o.tile, attackOf(o)]));
  const detour = Math.max(...attacks.values()) * s.style.detour;

  return options.flatMap((o): Candidate[] => {
    const { tile, rest } = o;
    const danger = dangerOf(s.threats, kindOf(tile));
    // 期待値がほぼ同じときは，使いにくい牌から捨てる
    const tidy = -tileWorth(s.view, tile) * 0.5;
    // 2つ以上戻る打牌は，降りるときだけの候補とする
    const attack = attacks.get(tile) ?? (o.shanten === lowest + 1 ? Math.min(attackOf(o), detour) : 0);
    const found: Candidate[] = [{ action: { type: 'discard', tile }, value: Math.max(attack, 0) - danger + tidy }];
    if (riichiTiles.includes(tile)) {
      const value = tenpaiValue(s, rest, melds, waitsOf(rest, melds), true, tile);
      found.push({ action: { type: 'riichi', tile }, value: value - danger + tidy });
    }
    return found;
  });
}

const tilesOf = (legal: readonly Action[], type: 'discard' | 'riichi'): TileId[] =>
  legal.flatMap((a) => (a.type === type ? [a.tile] : []));

/** 自分の手番 */
function decideTurn(view: PlayerView, style: Style, legal: readonly Action[]): Action {
  const s = analyze(view, style);
  const { hand } = view.own;
  const me = view.players[view.seat];
  const kan = chooseKan(s, hand, me.melds, legal, me.riichi !== 'none');
  if (kan) return kan;
  return best(discardCandidates(s, hand, me.melds, tilesOf(legal, 'discard'), tilesOf(legal, 'riichi'))).action;
}

/** 暗槓と加槓．だれも攻めておらず，向聴数が戻らないときだけ行う */
function chooseKan(
  s: Situation, hand: readonly TileId[], melds: readonly TableMeld[], legal: readonly Action[], inRiichi: boolean,
): Action | null {
  if (s.threats.some((t) => t.tenpai >= 0.4)) return null;
  const before = shanten(countKinds(hand), melds.length);
  for (const a of legal) {
    if (a.type !== 'ankan' && a.type !== 'kakan') continue;
    if (inRiichi) return a;
    const kind = a.type === 'ankan' ? a.kind : kindOf(a.tile);
    const rest = hand.filter((t) => kindOf(t) !== kind);
    if (shanten(countKinds(rest), melds.length + (a.type === 'ankan' ? 1 : 0)) <= before) return a;
  }
  return null;
}

/** 他家の捨て牌を鳴くか．鳴いた後の最善の打牌まで考えて，見送る場合と比べる */
function decideCall(view: PlayerView, style: Style, legal: readonly Action[]): Action {
  const pass: Action = { type: 'pass' };
  const { phase } = view;
  const calls = legal.filter((a) => a.type === 'pon' || a.type === 'chi'); // 大明槓は損になりやすいので選ばない
  if (calls.length === 0 || phase.type !== 'reaction') return pass;
  const s = analyze(view, style);
  const { hand } = view.own;
  const { melds } = view.players[view.seat];
  const now = shanten(countKinds(hand), melds.length);
  const passValue = Math.max(0, attackValue(s, hand, melds));

  const candidates = calls.flatMap((a): Candidate[] => {
    const rest = hand.filter((t) => !a.tiles.includes(t));
    const after: TableMeld[] = [...melds, { type: a.type, tiles: [...a.tiles, phase.tile], from: phase.from, calledTile: phase.tile }];
    const discards = rest.filter((t) => !isSwap(kindOf(t), kindOf(phase.tile), a.tiles.map(kindOf)));
    if (Math.min(...distinctDiscards(discards).map((t) => shanten(countKinds(rest.filter((x) => x !== t)), after.length))) >= now) {
      return []; // 手が進まない鳴きはしない
    }
    return [{ action: a, value: best(discardCandidates(s, rest, after, discards, [])).value }];
  });
  if (candidates.length === 0) return pass;
  const top = best(candidates);
  return top.value > passValue + style.callMargin ? top.action : pass;
}

/** 食い替えになる打牌か．実際の禁止はエンジンが行い，ここでは見込みの計算から除くだけ */
function isSwap(kind: Kind, called: Kind, own: readonly Kind[]): boolean {
  if (kind === called) return true;
  if (own[0] === own[1] || suitOf(kind) !== suitOf(called)) return false;
  const low = Math.min(called, ...own);
  return (called === low && kind === low + 3) || (called === low + 2 && kind === low - 1);
}

export const createLevel2 = (style: Style = DEFAULT_STYLE): Agent => ({
  name: 'レベル2',
  decide(view, legal) {
    const find = (type: Action['type']) => legal.find((a) => a.type === type);
    const fixed = find('tsumo') ?? find('ron') ?? find('finishGame');
    if (fixed) return fixed;
    // 么九牌が多ければ，流局にせず国士無双を狙う
    const nine = find('nineTerminals');
    if (nine && kokushiShanten(countKinds(view.own.hand)) > 2) return nine;
    return find('pass') ? decideCall(view, style, legal) : decideTurn(view, style, legal);
  },
});

export const level2: Agent = createLevel2();
