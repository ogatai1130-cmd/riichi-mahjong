/**
 * 守り: 相手ごとに，どの牌がどれくらい危険かを見積もる．
 *
 * 考え方: 相手の最後の待ちの形(両面，嵌張，辺張，シャンポン，単騎)をすべて挙げ，
 * 見えていない牌の枚数から「その形を持っている組み合わせの数」で重みを付ける．
 * 相手が捨てた牌などで和了できない形(フリテン)は候補から除く．
 * こうすると，現物，筋，壁(ノーチャンス)の安全さが，個別の規則なしに導かれる．
 */
import { doraFromIndicator, HAKU, isHonor, isRed, KIND_COUNT, kindOf, type Kind } from '../core/tiles.ts';
import type { PlayerView, PublicPlayer } from '../engine/public.ts';
import { pointsFor } from './value.ts';

export interface Threat {
  readonly seat: number;
  /** テンパイしている見込み(0〜1) */
  readonly tenpai: number;
  /** 放銃したときに失う点の見込み */
  readonly loss: number;
  /** 種類ごとの放銃率(テンパイしているとした場合) */
  readonly rates: readonly number[];
}

/** 形ごとの重み．組み合わせ1通りあたりの起こりやすさの比で，両面は手作りで残されやすいので大きい */
const WEIGHT = { ryanmen: 5, kanchan: 1, penchan: 1, shanpon: 1.7, tanki: 1.4 };

/** ロンされない牌の種類: 本人の捨て牌と，本人が見逃した(ロンしなかった)牌 */
export function safeKinds(view: PlayerView, p: PublicPlayer): Set<Kind> {
  const own = p.river.map((d) => kindOf(d.tile));
  // リーチ者は宣言後ずっと，それ以外の人は最後に捨てた後の分だけ，見逃しがフリテンになる
  const since = p.riichi === 'none' ? (p.river.at(-1)?.order ?? Infinity) : (p.river.find((d) => d.riichi)?.order ?? Infinity);
  const passed = view.players.flatMap((q) => q.river.filter((d) => d.order > since).map((d) => kindOf(d.tile)));
  // 今まさに反応を尋ねられている牌は，まだ見逃されたとは限らない
  const pending = view.phase.type === 'reaction' && view.phase.cause === 'discard' ? kindOf(view.phase.tile) : null;
  return new Set([...own, ...passed.filter((k) => k !== pending)]);
}

export function dealInRates(unseen: readonly number[], safe: ReadonlySet<Kind>): number[] {
  const weights = new Array<number>(KIND_COUNT).fill(0);
  let total = 0;
  const add = (weight: number, ...waits: Kind[]) => {
    if (weight <= 0 || waits.some((k) => safe.has(k))) return; // 1種類でも通っていれば全体がフリテン
    total += weight;
    for (const k of waits) weights[k] += weight;
  };
  for (let k = 0; k < KIND_COUNT; k++) {
    add((WEIGHT.shanpon * unseen[k] * (unseen[k] - 1)) / 2, k);
    add(WEIGHT.tanki * unseen[k], k);
    if (isHonor(k)) continue;
    const n = k % 9;
    if (n <= 7) {
      const pair = unseen[k] * unseen[k + 1];
      if (n === 0) add(WEIGHT.penchan * pair, k + 2);
      else if (n === 7) add(WEIGHT.penchan * pair, k - 1);
      else add(WEIGHT.ryanmen * pair, k - 1, k + 2);
    }
    if (n <= 6) add(WEIGHT.kanchan * unseen[k] * unseen[k + 2], k + 1);
  }
  return total === 0 ? weights : weights.map((w) => w / total);
}

/** 副露数と巡目から，テンパイの見込みを大まかに決める */
function tenpaiChance(p: PublicPlayer): number {
  if (p.riichi !== 'none') return 1;
  const melds = p.melds.length;
  const turn = p.river.length;
  const base = [0, 0.04, 0.16, 0.45, 1][melds];
  const perTurn = [0.006, 0.02, 0.035, 0.04, 0][melds];
  return Math.min(1, base + perTurn * Math.max(0, turn - 4));
}

function lossEstimate(view: PlayerView, p: PublicPlayer): number {
  const doras = view.doraIndicators.map((t) => doraFromIndicator(kindOf(t)));
  const tiles = p.melds.flatMap((m) => m.tiles);
  const visibleDora = tiles.reduce((n, t) => n + doras.filter((d) => d === kindOf(t)).length + (isRed(t) ? 1 : 0), 0);
  const isDealer = p.seat === view.dealer;
  // リーチは，一発や裏ドラも含めて平均3翻程度とみる
  if (p.riichi !== 'none') return pointsFor(3.2 + visibleDora, isDealer) + view.honba * 300;
  const honors = p.melds.filter((m) => {
    const k = kindOf(m.tiles[0]);
    return m.type !== 'chi' && (k >= HAKU || k === 27 + p.wind || k === 27 + view.roundWind);
  }).length;
  return pointsFor(1.3 + honors + visibleDora, isDealer) + view.honba * 300;
}

/** 自分以外の3人の脅威．unseen は種類ごとの，自分から見えていない枚数 */
export function threatsIn(view: PlayerView, unseen: readonly number[]): Threat[] {
  return view.players
    .filter((p) => p.seat !== view.seat)
    .map((p) => ({
      seat: p.seat,
      tenpai: tenpaiChance(p),
      loss: lossEstimate(view, p),
      rates: dealInRates(unseen, safeKinds(view, p)),
    }));
}

/** その種類を捨てたときに失う点の期待値 */
export const dangerOf = (threats: readonly Threat[], kind: Kind): number =>
  threats.reduce((sum, t) => sum + t.tenpai * t.rates[kind] * t.loss, 0);
