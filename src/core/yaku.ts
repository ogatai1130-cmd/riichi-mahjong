/** 役の判定． */
import { isClosed, isKan, type Decomposition, type Meld } from './agari.ts';
import {
  CHUN, countKinds, doraFromIndicator, EAST, HAKU, HATSU, isHonor, isRed, isTerminal, isYaochu, kindOf, suitOf,
  type Counts, type Kind, type TileId, type Wind,
} from './tiles.ts';

/** 和了したときの状況．点数計算に必要な情報をすべて含む */
export interface WinContext {
  /** 手の内の牌(副露を除き，和了牌を含む) */
  readonly concealed: readonly TileId[];
  readonly melds: readonly Meld[];
  readonly winTile: TileId;
  readonly winBy: 'tsumo' | 'ron';
  readonly seatWind: Wind;
  readonly roundWind: Wind;
  readonly riichi: 'none' | 'riichi' | 'double';
  readonly ippatsu: boolean;
  /** 嶺上牌でのツモ */
  readonly rinshan: boolean;
  /** 加槓された牌でのロン */
  readonly chankan: boolean;
  /** 最後のツモ牌，または最後の捨て牌での和了 */
  readonly lastTile: boolean;
  /** だれも鳴いていない，自分の最初のツモでの和了 */
  readonly firstDraw: boolean;
  readonly doraIndicators: readonly TileId[];
  readonly uraIndicators: readonly TileId[];
}

/** 和了牌がどの部分を完成させたか */
export type WaitShape = 'ryanmen' | 'kanchan' | 'penchan' | 'shanpon' | 'tanki';

/** 副露も含めて，役と符の計算に使う形へそろえた面子 */
export interface Group {
  readonly type: 'run' | 'triplet';
  readonly kind: Kind;
  /** 暗刻・暗槓・門前の順子なら true．ロンで完成した刻子は false */
  readonly concealed: boolean;
  readonly kan: boolean;
}

/** 分解と待ちの形を1つに決めた，手牌の読み方 */
export type Reading =
  | { readonly shape: 'standard'; readonly head: Kind; readonly groups: readonly Group[]; readonly wait: WaitShape }
  | { readonly shape: 'chiitoitsu' }
  | { readonly shape: 'kokushi' };

/** 役の翻数 [門前, 鳴き]．0 は鳴くと成立しないことを表す */
const YAKU = {
  立直: [1, 0], 両立直: [2, 0], 一発: [1, 0], 門前清自摸和: [1, 0], 平和: [1, 0], 断么九: [1, 1], 一盃口: [1, 0],
  '役牌 白': [1, 1], '役牌 發': [1, 1], '役牌 中': [1, 1], 場風牌: [1, 1], 自風牌: [1, 1],
  嶺上開花: [1, 1], 槍槓: [1, 1], 海底摸月: [1, 1], 河底撈魚: [1, 1],
  三色同順: [2, 1], 一気通貫: [2, 1], 混全帯么九: [2, 1],
  七対子: [2, 0], 対々和: [2, 2], 三暗刻: [2, 2], 三槓子: [2, 2], 三色同刻: [2, 2], 混老頭: [2, 2], 小三元: [2, 2],
  二盃口: [3, 0], 純全帯么九: [3, 2], 混一色: [3, 2], 清一色: [6, 5],
} as const satisfies Record<string, readonly [number, number]>;

export type YakuName = keyof typeof YAKU;
export type YakumanName =
  | '天和' | '地和' | '国士無双' | '四暗刻' | '大三元' | '小四喜' | '大四喜'
  | '字一色' | '緑一色' | '清老頭' | '四槓子' | '九蓮宝燈';

export interface Yaku {
  readonly name: YakuName;
  readonly han: number;
}

export interface DoraCount {
  readonly dora: number;
  readonly ura: number;
  readonly red: number;
}

/** 1つの分解から，和了牌の位置の違いによる読み方をすべて作る */
export function readingsOf(d: Decomposition, ctx: WinContext): Reading[] {
  if (d.shape !== 'standard') return [d];
  const win = kindOf(ctx.winTile);
  const called: Group[] = ctx.melds.map((m) => ({
    type: m.type === 'chi' ? 'run' : 'triplet',
    kind: Math.min(...m.tiles.map(kindOf)),
    concealed: m.type === 'ankan',
    kan: isKan(m),
  }));
  const inHand: Group[] = d.mentsu.map((m) => ({ ...m, concealed: true, kan: false }));
  const readings: Reading[] = [];
  if (d.head === win) readings.push({ shape: 'standard', head: d.head, groups: [...inHand, ...called], wait: 'tanki' });

  d.mentsu.forEach((m, i) => {
    let wait: WaitShape;
    if (m.type === 'triplet') {
      if (m.kind !== win) return;
      wait = 'shanpon';
    } else {
      const position = win - m.kind; // 順子の中で和了牌が何番目か
      if (position < 0 || position > 2) return;
      if (position === 1) wait = 'kanchan';
      // 12 に 3，89 に 7 が来た形だけが辺張
      else if ((position === 2 && m.kind % 9 === 0) || (position === 0 && m.kind % 9 === 6)) wait = 'penchan';
      else wait = 'ryanmen';
    }
    // シャンポン待ちをロンすると，完成した刻子は明刻として扱う
    const groups = inHand.map((g, j) =>
      j === i && wait === 'shanpon' && ctx.winBy === 'ron' ? { ...g, concealed: false } : g,
    );
    readings.push({ shape: 'standard', head: d.head, groups: [...groups, ...called], wait });
  });
  return readings;
}

/** 雀頭に符が付く牌か(三元牌，場風，自風) */
export const isValuePair = (k: Kind, ctx: WinContext): boolean =>
  k >= HAKU || k === EAST + ctx.seatWind || k === EAST + ctx.roundWind;

export function isPinfu(r: Reading, ctx: WinContext): boolean {
  return (
    r.shape === 'standard' && isClosed(ctx.melds) && r.wait === 'ryanmen' &&
    r.groups.every((g) => g.type === 'run') && !isValuePair(r.head, ctx)
  );
}

const allTiles = (ctx: WinContext): TileId[] => [...ctx.concealed, ...ctx.melds.flatMap((m) => m.tiles)];

const GREEN: readonly Kind[] = [19, 20, 21, 23, 25, HATSU]; // 2,3,4,6,8索と發

export function findYakuman(r: Reading, ctx: WinContext): YakumanName[] {
  const found: YakumanName[] = [];
  const kinds = allTiles(ctx).map(kindOf);

  if (ctx.firstDraw && ctx.winBy === 'tsumo' && ctx.melds.length === 0) {
    found.push(ctx.seatWind === 0 ? '天和' : '地和');
  }
  if (r.shape === 'kokushi') return [...found, '国士無双'];
  if (kinds.every(isHonor)) found.push('字一色');
  if (r.shape === 'chiitoitsu') return found;

  const triplets = r.groups.filter((g) => g.type === 'triplet');
  const countIn = (from: Kind, to: Kind) => triplets.filter((g) => g.kind >= from && g.kind <= to).length;
  const winds = countIn(EAST, EAST + 3);
  if (triplets.filter((g) => g.concealed).length === 4) found.push('四暗刻');
  if (countIn(HAKU, CHUN) === 3) found.push('大三元');
  if (winds === 4) found.push('大四喜');
  if (winds === 3 && r.head >= EAST && r.head <= EAST + 3) found.push('小四喜');
  if (kinds.every((k) => GREEN.includes(k))) found.push('緑一色');
  if (kinds.every(isTerminal)) found.push('清老頭');
  if (r.groups.filter((g) => g.kan).length === 4) found.push('四槓子');
  if (ctx.melds.length === 0 && isNineGates(countKinds(ctx.concealed))) found.push('九蓮宝燈');
  return found;
}

/** 1112345678999 に同じ色の1枚を加えた形 */
function isNineGates(counts: Counts): boolean {
  const suit = suitOf(counts.findIndex((c) => c > 0));
  if (suit === 3) return false;
  const own = counts.slice(suit * 9, suit * 9 + 9);
  return own.reduce((a, b) => a + b, 0) === 14 && own.every((c, i) => c >= (i === 0 || i === 8 ? 3 : 1));
}

/** 役満以外の役．ドラは役ではないので含めない */
export function findYaku(r: Reading, ctx: WinContext): Yaku[] {
  const closed = isClosed(ctx.melds);
  const found: Yaku[] = [];
  const add = (name: YakuName) => {
    const han = YAKU[name][closed ? 0 : 1];
    if (han > 0) found.push({ name, han });
  };
  const tsumo = ctx.winBy === 'tsumo';
  const kinds = allTiles(ctx).map(kindOf);

  // 状況による役
  if (ctx.riichi === 'riichi') add('立直');
  if (ctx.riichi === 'double') add('両立直');
  if (ctx.riichi !== 'none' && ctx.ippatsu) add('一発');
  if (tsumo) add('門前清自摸和');
  if (tsumo && ctx.rinshan) add('嶺上開花');
  if (!tsumo && ctx.chankan) add('槍槓');
  // 嶺上牌は山の最後の牌ではないので，海底摸月とは重ならない
  if (tsumo && ctx.lastTile && !ctx.rinshan) add('海底摸月');
  if (!tsumo && ctx.lastTile) add('河底撈魚');

  // 使っている牌の種類だけで決まる役
  if (!kinds.some(isYaochu)) add('断么九');
  const suits = new Set(kinds.filter((k) => !isHonor(k)).map(suitOf));
  if (suits.size === 1) add(kinds.some(isHonor) ? '混一色' : '清一色');
  if (kinds.every(isYaochu)) add('混老頭');

  if (r.shape === 'chiitoitsu') add('七対子');
  if (r.shape !== 'standard') return found;

  // 面子の組み合わせによる役
  const runs = r.groups.filter((g) => g.type === 'run').map((g) => g.kind);
  const triplets = r.groups.filter((g) => g.type === 'triplet');
  const hasTriplet = (k: Kind) => triplets.some((g) => g.kind === k);

  if (isPinfu(r, ctx)) add('平和');
  if (closed) {
    let pairs = 0;
    for (const k of new Set(runs)) pairs += Math.floor(runs.filter((x) => x === k).length / 2);
    if (pairs === 1) add('一盃口');
    if (pairs === 2) add('二盃口');
  }

  if (hasTriplet(HAKU)) add('役牌 白');
  if (hasTriplet(HATSU)) add('役牌 發');
  if (hasTriplet(CHUN)) add('役牌 中');
  if (hasTriplet(EAST + ctx.roundWind)) add('場風牌');
  if (hasTriplet(EAST + ctx.seatWind)) add('自風牌');

  if (runs.some((k) => k < 9 && runs.includes(k + 9) && runs.includes(k + 18))) add('三色同順');
  if ([0, 9, 18].some((s) => [0, 3, 6].every((n) => runs.includes(s + n)))) add('一気通貫');
  if (triplets.some((g) => g.kind < 9 && hasTriplet(g.kind + 9) && hasTriplet(g.kind + 18))) add('三色同刻');

  if (triplets.length === 4) add('対々和');
  if (triplets.filter((g) => g.concealed).length === 3) add('三暗刻');
  if (triplets.filter((g) => g.kan).length === 3) add('三槓子');
  if (r.head >= HAKU && triplets.filter((g) => g.kind >= HAKU).length === 2) add('小三元');

  // 全部の面子と雀頭に么九牌が入る役．順子がなければ混老頭か清老頭になる
  const everyGroupHasYaochu =
    isYaochu(r.head) &&
    r.groups.every((g) => (g.type === 'run' ? isTerminal(g.kind) || isTerminal(g.kind + 2) : isYaochu(g.kind)));
  if (runs.length > 0 && everyGroupHasYaochu) add(kinds.some(isHonor) ? '混全帯么九' : '純全帯么九');

  return found;
}

export function countDora(ctx: WinContext): DoraCount {
  const tiles = allTiles(ctx);
  const counts = countKinds(tiles);
  const sum = (indicators: readonly TileId[]) =>
    indicators.reduce((n, id) => n + counts[doraFromIndicator(kindOf(id))], 0);
  return {
    dora: sum(ctx.doraIndicators),
    ura: ctx.riichi === 'none' ? 0 : sum(ctx.uraIndicators),
    red: tiles.filter(isRed).length,
  };
}
