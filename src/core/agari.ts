/** 和了形の判定と，面子分解の列挙． */
import { canStartRun, countKinds, isHonor, KIND_COUNT, kindOf, YAOCHU_KINDS, type Counts, type Kind, type TileId } from './tiles.ts';

/** 副露(暗槓を含む) */
export interface Meld {
  readonly type: 'chi' | 'pon' | 'daiminkan' | 'kakan' | 'ankan';
  readonly tiles: readonly TileId[];
}

/** 面子．kind は順子なら最小の牌，刻子ならその牌 */
export interface Mentsu {
  readonly type: 'run' | 'triplet';
  readonly kind: Kind;
}

export type Decomposition =
  | { readonly shape: 'standard'; readonly head: Kind; readonly mentsu: readonly Mentsu[] }
  | { readonly shape: 'chiitoitsu' }
  | { readonly shape: 'kokushi' };

export const isKan = (m: Meld): boolean => m.type === 'daiminkan' || m.type === 'kakan' || m.type === 'ankan';
/** 門前(暗槓だけなら門前のまま) */
export const isClosed = (melds: readonly Meld[]): boolean => melds.every((m) => m.type === 'ankan');

const total = (c: Counts): number => c.reduce((a, b) => a + b, 0);

/**
 * 手の内の牌(副露を除き，和了牌を含む)の分け方をすべて列挙する．
 * 和了形でなければ空の配列を返す．
 */
export function decompose(counts: Counts, meldCount: number): Decomposition[] {
  if (total(counts) !== 14 - 3 * meldCount) return [];
  const result: Decomposition[] = [];
  for (let head = 0; head < KIND_COUNT; head++) {
    if (counts[head] < 2) continue;
    const rest = [...counts];
    rest[head] -= 2;
    for (const mentsu of splitMentsu(rest)) result.push({ shape: 'standard', head, mentsu });
  }
  if (meldCount === 0) {
    if (counts.filter((c) => c === 2).length === 7) result.push({ shape: 'chiitoitsu' });
    if (YAOCHU_KINDS.every((k) => counts[k] >= 1) && YAOCHU_KINDS.some((k) => counts[k] === 2)) {
      result.push({ shape: 'kokushi' });
    }
  }
  return result;
}

/**
 * すべての牌を面子に分ける方法を列挙する．
 *
 * 小さい牌から順に見ると，その牌は「刻子になる」か「自分を先頭とする順子になる」しかない．
 * 刻子の数を決めれば残りの順子の数も決まるので，重複なく全通りを調べられる．
 */
function splitMentsu(counts: number[], from: Kind = 0): Mentsu[][] {
  let k = from;
  while (k < KIND_COUNT && counts[k] === 0) k++;
  if (k === KIND_COUNT) return [[]];

  const result: Mentsu[][] = [];
  for (let triplets = 0; triplets * 3 <= counts[k]; triplets++) {
    const runs = counts[k] - triplets * 3;
    if (runs > 0 && !(canStartRun(k) && counts[k + 1] >= runs && counts[k + 2] >= runs)) continue;
    const rest = [...counts];
    rest[k] = 0;
    if (runs > 0) {
      rest[k + 1] -= runs;
      rest[k + 2] -= runs;
    }
    const here: Mentsu[] = [
      ...Array.from({ length: triplets }, () => ({ type: 'triplet', kind: k }) as const),
      ...Array.from({ length: runs }, () => ({ type: 'run', kind: k }) as const),
    ];
    for (const tail of splitMentsu(rest, k + 1)) result.push([...here, ...tail]);
  }
  return result;
}

export const isAgari = (counts: Counts, meldCount: number): boolean => decompose(counts, meldCount).length > 0;

/**
 * 待ち牌の種類を，和了形になるかどうかだけで求める(役の有無は問わない)．
 * フリテンの判定にも，この「形だけの待ち」を使う．
 *
 * 自分で4枚すべて持っている牌は，5枚目が存在しないので待ちに含めない．
 */
export function waitsOf(concealed: readonly TileId[], melds: readonly Meld[]): Kind[] {
  const counts = countKinds(concealed);
  if (total(counts) !== 13 - 3 * melds.length) return [];
  const owned = countKinds([...concealed, ...melds.flatMap((m) => m.tiles)]);
  const waits: Kind[] = [];
  for (let k = 0; k < KIND_COUNT; k++) {
    if (owned[k] >= 4 || !couldComplete(counts, k, melds.length)) continue;
    counts[k]++;
    if (isAgari(counts, melds.length)) waits.push(k);
    counts[k]--;
  }
  return waits;
}

/** 近くに牌がない種類を先に除き，無駄な分解を省く */
function couldComplete(counts: Counts, k: Kind, meldCount: number): boolean {
  if (counts[k] > 0) return true;
  if (meldCount === 0 && YAOCHU_KINDS.includes(k)) return true; // 国士無双の可能性
  if (isHonor(k)) return false;
  const n = k % 9;
  return (n > 0 && counts[k - 1] > 0) || (n < 8 && counts[k + 1] > 0);
}

/**
 * 自分の捨て牌によるフリテン．
 * 待ちのうち1種類でも捨てていれば，ほかの待ち牌でもロンできない．
 */
export function isDiscardFuriten(waits: readonly Kind[], ownDiscards: readonly TileId[]): boolean {
  const discarded = new Set(ownDiscards.map(kindOf));
  return waits.some((k) => discarded.has(k));
}
