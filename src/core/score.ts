/** 和了の評価．役，符，翻をまとめて基本点を求める． */
import { decompose } from './agari.ts';
import { calculateFu, type FuResult } from './fu.ts';
import { countKinds } from './tiles.ts';
import {
  countDora, findYaku, findYakuman, readingsOf,
  type DoraCount, type Reading, type WinContext, type Yaku, type YakumanName,
} from './yaku.ts';

export type LimitName = '満貫' | '跳満' | '倍満' | '三倍満' | '数え役満' | '役満';

export interface WinResult {
  readonly reading: Reading;
  readonly yaku: readonly Yaku[];
  /** 空でなければ役満．通常の役，ドラ，符は使わない */
  readonly yakuman: readonly YakumanName[];
  readonly dora: DoraCount;
  readonly fu: FuResult;
  /** 役とドラの合計翻数(役満のときは0) */
  readonly han: number;
  /** 支払額の計算の元になる点数 */
  readonly base: number;
  readonly limit: LimitName | null;
}

export const YAKUMAN_BASE = 8000;

/** 符と翻から基本点を求める(役満以外) */
export function basePoints(fu: number, han: number): { base: number; limit: LimitName | null } {
  if (han >= 13) return { base: YAKUMAN_BASE, limit: '数え役満' };
  if (han >= 11) return { base: 6000, limit: '三倍満' };
  if (han >= 8) return { base: 4000, limit: '倍満' };
  if (han >= 6) return { base: 3000, limit: '跳満' };
  const base = fu * 2 ** (han + 2);
  // 切り上げ満貫は採用しないので，1920点(30符4翻など)は満貫にしない
  return han === 5 || base >= 2000 ? { base: 2000, limit: '満貫' } : { base, limit: null };
}

/**
 * 和了を評価する．和了形でない，または役がないときは null．
 * 読み方が複数あるときは，点数が最も高いものを採用する(高点法)．
 */
export function evaluateWin(ctx: WinContext): WinResult | null {
  if (!ctx.concealed.includes(ctx.winTile)) throw new Error('手の内の牌に和了牌が含まれていません');
  const dora = countDora(ctx);
  let best: WinResult | null = null;
  for (const d of decompose(countKinds(ctx.concealed), ctx.melds.length)) {
    for (const reading of readingsOf(d, ctx)) {
      const result = evaluateReading(reading, ctx, dora);
      if (result && (!best || isBetter(result, best))) best = result;
    }
  }
  return best;
}

function evaluateReading(reading: Reading, ctx: WinContext, dora: DoraCount): WinResult | null {
  const fu = calculateFu(reading, ctx);
  const yakuman = findYakuman(reading, ctx);
  if (yakuman.length > 0) {
    // 異なる役満の複合は加算する．1つの役満を2倍にする規則は採用しない
    return { reading, yaku: [], yakuman, dora, fu, han: 0, base: YAKUMAN_BASE * yakuman.length, limit: '役満' };
  }
  const yaku = findYaku(reading, ctx);
  if (yaku.length === 0) return null; // ドラだけでは和了できない
  const han = yaku.reduce((n, y) => n + y.han, 0) + dora.dora + dora.ura + dora.red;
  return { reading, yaku, yakuman, dora, fu, han, ...basePoints(fu.fu, han) };
}

function isBetter(a: WinResult, b: WinResult): boolean {
  if (a.base !== b.base) return a.base > b.base;
  // 数え役満と同点なら，本来の役満として扱う
  if (a.yakuman.length !== b.yakuman.length) return a.yakuman.length > b.yakuman.length;
  if (a.han !== b.han) return a.han > b.han;
  return a.fu.fu > b.fu.fu;
}
