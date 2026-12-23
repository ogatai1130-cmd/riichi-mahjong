/**
 * 牌の表し方．
 *
 * - Kind(種類): 0〜33．萬子 0〜8，筒子 9〜17，索子 18〜26，字牌 27〜33(東南西北白發中)
 * - TileId(実物の1枚): 0〜135．Math.floor(id / 4) が種類になる
 *
 * 役や面子の判定には種類だけが必要で，赤ドラや牌の重複検査には実物の区別が必要なので，
 * 2つの番号を使い分ける．
 */
export type Kind = number;
export type TileId = number;
/** 0:東 1:南 2:西 3:北 */
export type Wind = 0 | 1 | 2 | 3;
/** 種類ごとの枚数(長さ34) */
export type Counts = readonly number[];

export const KIND_COUNT = 34;
export const TILE_COUNT = 136;

export const EAST = 27;
export const HAKU = 31;
export const HATSU = 32;
export const CHUN = 33;

/** 赤ドラ．各色の5の1枚目(5m, 5p, 5s) */
export const RED_FIVES: readonly TileId[] = [4 * 4, 13 * 4, 22 * 4];

export const kindOf = (id: TileId): Kind => Math.floor(id / 4);
export const isRed = (id: TileId): boolean => RED_FIVES.includes(id);
export const isHonor = (k: Kind): boolean => k >= 27;
/** 0:萬子 1:筒子 2:索子 3:字牌 */
export const suitOf = (k: Kind): number => Math.floor(k / 9);
/** 数牌の数字(1〜9)．字牌では東=1 … 中=7 */
export const numberOf = (k: Kind): number => (k % 9) + 1;
/** 老頭牌(1と9) */
export const isTerminal = (k: Kind): boolean => !isHonor(k) && (k % 9 === 0 || k % 9 === 8);
/** 么九牌(1，9，字牌) */
export const isYaochu = (k: Kind): boolean => isHonor(k) || isTerminal(k);

export const YAOCHU_KINDS: readonly Kind[] = Array.from({ length: KIND_COUNT }, (_, k) => k).filter(isYaochu);

/** この種類を先頭にして順子を作れるか(1〜7の数牌) */
export const canStartRun = (k: Kind): boolean => !isHonor(k) && k % 9 <= 6;

export function countKinds(ids: readonly TileId[]): number[] {
  const counts = new Array<number>(KIND_COUNT).fill(0);
  for (const id of ids) counts[kindOf(id)]++;
  return counts;
}

/** ドラ表示牌から，ドラになる種類を求める(9の次は1，北の次は東，中の次は白) */
export function doraFromIndicator(indicator: Kind): Kind {
  if (!isHonor(indicator)) return indicator % 9 === 8 ? indicator - 8 : indicator + 1;
  if (indicator < HAKU) return indicator === EAST + 3 ? EAST : indicator + 1;
  return indicator === CHUN ? HAKU : indicator + 1;
}
