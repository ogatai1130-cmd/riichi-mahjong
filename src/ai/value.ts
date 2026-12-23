/** 手の価値: 和了できたときの点数の見込み． */
import { isClosed } from '../core/agari.ts';
import { basePoints, evaluateWin } from '../core/score.ts';
import {
  countKinds, EAST, HAKU, isHonor, isRed, isYaochu, KIND_COUNT, kindOf, suitOf, type Kind, type TileId,
} from '../core/tiles.ts';
import type { PlayerView, TableMeld } from '../engine/public.ts';
import { doraOf } from './efficiency.ts';

/** 小数の翻数にも対応した点数の目安．整数の翻の間は直線で補う */
export function pointsFor(han: number, dealer: boolean, fu = 30): number {
  const h = Math.max(1, han);
  const low = Math.floor(h);
  const at = (n: number) => basePoints(fu, n).base;
  return (at(low) + (at(low + 1) - at(low)) * (h - low)) * (dealer ? 6 : 4);
}

/** 本場と供託は，だれが和了しても同じ額を受け取る */
export const tableBonus = (view: PlayerView): number => view.honba * 300 + view.deposits * 1000;

/** リーチに伴う一発，裏ドラ，ツモの平均的な上乗せ */
const RIICHI_EXTRA = 0.7;

/**
 * テンパイ前の手について，和了時の点数の見込みを求める．
 * 鳴いた手では，役が付く見込みも掛ける(役がなければ和了できないため)．
 */
export function estimateValue(
  view: PlayerView, hand: readonly TileId[], melds: readonly TableMeld[], shanten: number, unseen: readonly number[],
): number {
  const counts = countKinds(hand);
  const closed = isClosed(melds);
  let han = 0;
  let noYaku = 1; // どの役も付かない見込み
  const chance = (p: number, value: number) => {
    han += p * value;
    noYaku *= 1 - p;
  };

  const wind = EAST + view.players[view.seat].wind;
  const round = EAST + view.roundWind;
  for (let k = EAST; k < KIND_COUNT; k++) {
    const value = k >= HAKU ? 1 : (k === wind ? 1 : 0) + (k === round ? 1 : 0);
    if (value === 0) continue;
    const called = melds.some((m) => m.type !== 'chi' && kindOf(m.tiles[0]) === k);
    if (called || counts[k] >= 3) chance(1, value);
    else if (counts[k] === 2) chance([0, 0.35, 0.6][Math.min(2, unseen[k])], value);
  }

  const meldKinds = melds.flatMap((m) => m.tiles.map(kindOf));
  if (!meldKinds.some(isYaochu)) {
    const outside = hand.filter((t) => isYaochu(kindOf(t))).length;
    chance(outside === 0 ? 0.85 : outside <= shanten ? 0.45 : 0, 1);
  }

  for (let suit = 0; suit < 3; suit++) {
    const off = (k: Kind) => !isHonor(k) && suitOf(k) !== suit;
    if (meldKinds.some(off)) continue;
    const outside = hand.filter((t) => off(kindOf(t))).length;
    chance(outside === 0 ? 0.95 : outside < shanten ? 0.2 : 0, closed ? 3 : 2);
  }

  if (!closed && melds.every((m) => m.type !== 'chi')) {
    const sets = melds.length + counts.filter((c) => c >= 2).length;
    if (sets >= 5) chance(0.6, 2);
  }

  const dora = [...hand, ...melds.flatMap((m) => m.tiles)].reduce((n, t) => n + doraOf(view, t), 0);
  const dealer = view.seat === view.dealer;
  if (closed) {
    // 鳴いていなければリーチで役が付く．順子が多い手は平和の見込みも足す
    const pinfu = counts.filter((c) => c >= 3).length === 0 ? 0.4 : 0;
    return pointsFor(1 + RIICHI_EXTRA + pinfu + han + dora, dealer);
  }
  const yaku = 1 - noYaku;
  return yaku === 0 ? 0 : yaku * pointsFor(han / yaku + dora, dealer);
}

export interface WaitValue {
  readonly kind: Kind;
  /** 見えていない枚数 */
  readonly left: number;
  /** 和了できないときは 0 */
  readonly ron: number;
  readonly tsumo: number;
}

/** テンパイの手について，待ち牌ごとの点数を規則どおりに計算する */
export function waitValues(
  view: PlayerView, hand: readonly TileId[], melds: readonly TableMeld[], waits: readonly Kind[],
  unseen: readonly number[], riichi: boolean,
): WaitValue[] {
  const dealer = view.seat === view.dealer;
  const seen = new Set([...hand, ...melds.flatMap((m) => m.tiles)]);
  const evaluate = (kind: Kind, winBy: 'ron' | 'tsumo'): number => {
    // 見込みの計算なので，できるだけ赤でない牌で和了したとみなす
    const ids = [3, 2, 1, 0].map((i) => kind * 4 + i).filter((t) => !seen.has(t));
    const winTile = ids.find((t) => !isRed(t)) ?? ids[0];
    if (winTile === undefined) return 0;
    const win = evaluateWin({
      concealed: [...hand, winTile], melds, winTile, winBy,
      seatWind: view.players[view.seat].wind, roundWind: view.roundWind,
      riichi: riichi ? 'riichi' : 'none',
      ippatsu: false, rinshan: false, chankan: false, lastTile: false, firstDraw: false,
      doraIndicators: view.doraIndicators, uraIndicators: [],
    });
    if (!win) return 0;
    if (win.yakuman.length > 0) return win.base * (dealer ? 6 : 4);
    return pointsFor(win.han + (riichi ? 0.5 : 0), dealer, win.fu.fu);
  };
  return waits.map((kind) => ({ kind, left: unseen[kind], ron: evaluate(kind, 'ron'), tsumo: evaluate(kind, 'tsumo') }));
}
