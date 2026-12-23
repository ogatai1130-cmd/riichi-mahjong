/**
 * 山．136枚を並べ，役割ごとに切り分ける．
 *
 * 実物の麻雀では積み方や取り出す位置に作法があるが，よく混ざっていれば
 * 結果の確率は同じなので，先頭から順に使う単純な形にする．
 */
import { shuffled, type Random } from './random.ts';
import { TILE_COUNT, type TileId } from './tiles.ts';

export interface Wall {
  /** 配牌とツモに使う122枚．前から順に使う */
  readonly live: readonly TileId[];
  /** 嶺上牌4枚 */
  readonly rinshan: readonly TileId[];
  /** ドラ表示牌になりうる5枚(最初の1枚だけが開局時に見える) */
  readonly doraIndicators: readonly TileId[];
  /** 裏ドラ表示牌になりうる5枚 */
  readonly uraIndicators: readonly TileId[];
}

export interface Deal {
  /** 親から順に，13枚ずつの配牌 */
  readonly hands: readonly (readonly TileId[])[];
  /** 配牌後にツモに使う70枚 */
  readonly draws: readonly TileId[];
}

export const createWall = (random: Random): Wall =>
  wallFromTiles(shuffled(Array.from({ length: TILE_COUNT }, (_, i) => i), random));

/** 並び順を指定して山を作る．珍しい局面のテストにも使う */
export function wallFromTiles(tiles: readonly TileId[]): Wall {
  if (tiles.length !== TILE_COUNT || new Set(tiles).size !== TILE_COUNT) {
    throw new Error('山には136枚の異なる牌が必要です');
  }
  if (tiles.some((t) => !Number.isInteger(t) || t < 0 || t >= TILE_COUNT)) {
    throw new Error('山に存在しない牌があります');
  }
  return {
    live: tiles.slice(0, 122),
    rinshan: tiles.slice(122, 126),
    doraIndicators: tiles.slice(126, 131),
    uraIndicators: tiles.slice(131, 136),
  };
}

export const dealFrom = (wall: Wall): Deal => ({
  hands: [0, 1, 2, 3].map((i) => wall.live.slice(i * 13, (i + 1) * 13)),
  draws: wall.live.slice(52),
});
