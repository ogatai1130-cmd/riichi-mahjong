import { describe, expect, it } from 'vitest';
import { winPayment, type WinPaymentInput } from '../../src/core/payment.ts';

const sum = (d: readonly number[]) => d.reduce((a, b) => a + b, 0);
const pay = (o: Partial<WinPaymentInput>) =>
  winPayment({ base: 960, winner: 1, dealer: 0, loser: 2, honba: 0, deposits: 0, ...o });

describe('支払い．席0が親', () => {
  it('子のロン，2本場，供託1本', () => {
    // 960×4=3840→3900．本場 300×2=600 で 4500．供託 +1000
    expect(pay({ honba: 2, deposits: 1 })).toEqual([0, 5500, -4500, 0]);
  });
  it('子のツモ，1本場', () => {
    // 子 960→1000+100，親 1920→2000+100
    expect(pay({ loser: null, honba: 1 })).toEqual([-2100, 4300, -1100, -1100]);
  });
  it('親のツモ，1本場', () => {
    // 1280×2=2560→2600+100 を3人から
    expect(pay({ base: 1280, winner: 0, loser: null, honba: 1 })).toEqual([8100, -2700, -2700, -2700]);
  });
  it('増減の合計は，常に供託の分だけになる', () => {
    for (const base of [240, 320, 400, 640, 960, 1280, 1600, 1920, 2000, 3000, 4000, 6000, 8000, 16000])
      for (const winner of [0, 1, 2, 3] as const)
        for (const loser of [null, 0, 1, 2, 3] as const) {
          if (loser === winner) continue;
          const d = winPayment({ base, winner, dealer: 0, loser, honba: 3, deposits: 2 });
          expect(sum(d)).toBe(2000);
          expect(d.every((x) => x % 100 === 0)).toBe(true);
        }
  });
});

describe('責任払い．席1(子)が和了，席3が責任者', () => {
  const yakuman = { base: 8000, liability: { seat: 3, units: 1 } } as const;
  it('ツモは責任者が全額と本場を払う', () => {
    expect(pay({ ...yakuman, loser: null, honba: 1 })).toEqual([0, 32300, 0, -32300]);
  });
  it('ほかの人からのロンは折半．本場は責任者が払う', () => {
    expect(pay({ ...yakuman, loser: 2, honba: 1 })).toEqual([0, 32300, -16000, -16300]);
  });
  it('責任者からのロンは責任者が全額', () => {
    expect(pay({ ...yakuman, loser: 3 })).toEqual([0, 32000, 0, -32000]);
  });
  it('複合した役満のうち，責任の対象でない分は通常どおり払う(ツモ)', () => {
    // 大三元(責任払い)+字一色の2倍役満．大三元32000は席3．字一色は親16000，子8000ずつ
    expect(pay({ ...yakuman, base: 16000, loser: null })).toEqual([-16000, 64000, -8000, -40000]);
  });
  it('複合した役満のうち，責任の対象でない分は放銃者が払う(ロン)', () => {
    // 席2: 字一色32000 + 大三元の半分16000．席3: 大三元の半分16000
    expect(pay({ ...yakuman, base: 16000, loser: 2 })).toEqual([0, 64000, -48000, -16000]);
  });
});
