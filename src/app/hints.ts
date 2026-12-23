/** 初心者向けの表示(向聴数，待ち，残り枚数)を，見える情報だけから求める． */
import { visibleCounts } from '../ai/efficiency.ts';
import { waitsOf } from '../core/agari.ts';
import { shanten } from '../core/shanten.ts';
import { countKinds, type Kind, type TileId } from '../core/tiles.ts';
import type { PlayerView } from '../engine/public.ts';

export interface HandHint {
  /** -1:和了形  0:テンパイ */
  readonly shanten: number;
  /** テンパイのときの待ちと，まだ見えていない枚数 */
  readonly waits: readonly { readonly kind: Kind; readonly left: number }[];
}

/** discard を捨てた後の手について求める．null なら引いた牌を除いた手 */
export function hintFor(view: PlayerView, discard: TileId | null = null): HandHint {
  const melds = view.players[view.seat].melds;
  const out = discard ?? view.own.drawn;
  const hand = view.own.hand.filter((t) => t !== out);
  const visible = visibleCounts(view);
  return {
    shanten: shanten(countKinds(hand), melds.length),
    waits: waitsOf(hand, melds).map((kind) => ({ kind, left: 4 - visible[kind] })),
  };
}
