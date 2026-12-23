import { describe, expect, it } from 'vitest';
import { winPayment } from '../../src/core/payment.ts';
import { basePoints, evaluateWin } from '../../src/core/score.ts';
import type { WinContext } from '../../src/core/yaku.ts';
import { contextOf } from '../helpers.ts';
import { SCORE_CASES, type ScoreCase } from './score-cases.ts';

/** 席0を親とし，和了者を親か席1に置いて，実際の支払額を求める */
function payOf(c: ScoreCase, base: number) {
  const winner = c.seat === '東' ? 0 : 1;
  const loser = c.by === 'ron' ? 2 : null;
  const d = winPayment({ base, winner, dealer: 0, loser, honba: 0, deposits: 0 });
  if (loser !== null) return -d[2];
  return winner === 0 ? [-d[1]] : [-d[2], -d[0]];
}

describe('手計算の例', () => {
  it.each(SCORE_CASES.map((c) => [`${c.group}: ${c.title}`, c] as const))('%s', (_, c) => {
    const result = evaluateWin(contextOf(c));
    expect(result).not.toBeNull();
    const r = result!;
    const yaku = Object.fromEntries([...r.yaku.map((y) => [y.name, y.han]), ...r.yakuman.map((n) => [n, 0])]);
    expect(yaku).toEqual(c.expect.yaku);
    if (r.yakuman.length === 0) expect(r.dora.dora + r.dora.ura + r.dora.red).toBe(c.expect.doraHan ?? 0);
    if (c.expect.fu !== undefined) expect(r.fu.fu).toBe(c.expect.fu);
    expect(r.limit).toBe(c.expect.limit ?? null);
    expect(payOf(c, r.base)).toEqual(c.expect.pay);
  });
});

describe('和了できない手', () => {
  const base = { group: '符', title: '', calc: '', expect: { yaku: {}, pay: 0 } } as const;
  const evaluate = (c: Pick<ScoreCase, 'hand' | 'win' | 'by'> & Partial<ScoreCase>, over: Partial<WinContext> = {}) =>
    evaluateWin({ ...contextOf({ ...base, ...c }), ...over });

  it('ドラがあっても役がなければ和了できない', () => {
    expect(evaluate({ hand: '067m345p67s99s', melds: ['chi 123m'], win: '8s', by: 'ron', dora: '8s' })).toBeNull();
  });
  it('面子がそろっていなければ和了できない', () => {
    expect(evaluate({ hand: '123567m345p67s99s', win: '1z', by: 'tsumo' })).toBeNull();
  });
  it('同じ牌4枚は七対子の2対子にならない', () => {
    expect(evaluate({ hand: '1111m5577p22s11z5z', win: '5z', by: 'ron' })).toBeNull();
  });
  it('鳴いていると，自摸和と平和は付かず役なしになる', () => {
    expect(evaluate({ hand: '567m345p67s99s', melds: ['chi 123m'], win: '8s', by: 'tsumo' })).toBeNull();
  });
  it('嶺上開花と海底摸月は重ならない', () => {
    const r = evaluate({
      hand: '567m345p67s99s', melds: ['daiminkan 2222s'], win: '8s', by: 'tsumo', flags: ['rinshan', 'lastTile'],
    });
    expect(r?.yaku.map((y) => y.name)).toEqual(['嶺上開花']);
  });
});

describe('基本点と上限', () => {
  it.each([
    // 符, 翻, 基本点, 名称 (基本点 = 符 × 2^(翻+2)．2000で頭打ち)
    [30, 1, 240, null], [40, 3, 1280, null], [60, 3, 1920, null], [70, 3, 2000, '満貫'],
    [25, 4, 1600, null], [30, 4, 1920, null], [40, 4, 2000, '満貫'], [20, 5, 2000, '満貫'],
    [30, 6, 3000, '跳満'], [30, 7, 3000, '跳満'], [30, 8, 4000, '倍満'], [30, 10, 4000, '倍満'],
    [30, 11, 6000, '三倍満'], [30, 12, 6000, '三倍満'], [30, 13, 8000, '数え役満'], [30, 20, 8000, '数え役満'],
  ] as const)('%i符%i翻 → %i (%s)', (fu, han, base, limit) => {
    expect(basePoints(fu, han)).toEqual({ base, limit });
  });
});
