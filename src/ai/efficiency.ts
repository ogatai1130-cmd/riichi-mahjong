/** 牌効率: どの牌を捨てると和了に近づくかを，見える情報だけから数える． */
import { acceptance, shanten } from '../core/shanten.ts';
import { countKinds, isRed, kindOf, type Kind, type TileId } from '../core/tiles.ts';
import type { PlayerView } from '../engine/public.ts';

export interface DiscardOption {
  readonly tile: TileId;
  /** 捨てた後の向聴数 */
  readonly shanten: number;
  /** 引くと向聴数が進む牌の種類 */
  readonly accepts: readonly Kind[];
  /** その牌のうち，まだ見えていない枚数の合計 */
  readonly acceptCount: number;
}

/** 種類ごとに，自分から見えている枚数(手牌，副露，河，ドラ表示牌) */
export function visibleCounts(view: PlayerView): number[] {
  return countKinds([
    ...view.own.hand,
    ...view.doraIndicators,
    ...view.players.flatMap((p) => [
      ...p.melds.flatMap((m) => m.tiles),
      ...p.river.filter((d) => d.calledBy === null).map((d) => d.tile), // 鳴かれた牌は副露で数える
    ]),
  ]);
}

/**
 * 捨てる牌の候補を，向聴数が小さい順，受け入れ枚数が多い順に並べる．
 * 受け入れは計算量が多いので，向聴数が最小になる候補だけについて求める．
 */
export function rankDiscards(view: PlayerView, candidates: readonly TileId[]): DiscardOption[] {
  const melds = view.players[view.seat].melds.length;
  const counts = countKinds(view.own.hand);
  const visible = visibleCounts(view);

  // 同じ種類が複数あれば，赤でない方を捨てる
  const byKind = new Map<Kind, TileId>();
  for (const tile of candidates) {
    const known = byKind.get(kindOf(tile));
    if (known === undefined || isRed(known)) byKind.set(kindOf(tile), tile);
  }
  const after = (kind: Kind) => counts.map((n, k) => (k === kind ? n - 1 : n));
  const scored = [...byKind].map(([kind, tile]) => ({ kind, tile, shanten: shanten(after(kind), melds) }));
  const best = Math.min(...scored.map((s) => s.shanten));
  return scored
    .filter((s) => s.shanten === best)
    .map(({ kind, tile }) => {
      const accepts = acceptance(after(kind), melds);
      return { tile, shanten: best, accepts, acceptCount: accepts.reduce((n, k) => n + 4 - visible[k], 0) };
    })
    .sort((a, b) => b.acceptCount - a.acceptCount);
}
