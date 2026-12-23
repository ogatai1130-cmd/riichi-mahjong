/** 和了による点数の移動．4人分の増減で表す． */
import { YAKUMAN_BASE } from './score.ts';

/** 席の番号．反時計回り(ツモ番の順)に 0〜3 */
export type Seat = 0 | 1 | 2 | 3;
export type Deltas = readonly [number, number, number, number];

/** 責任払い．units は責任の対象になる役満の数 */
export interface Liability {
  readonly seat: Seat;
  readonly units: number;
}

export interface WinPaymentInput {
  readonly base: number;
  readonly winner: Seat;
  readonly dealer: Seat;
  /** ツモなら null，ロンなら放銃者 */
  readonly loser: Seat | null;
  /** 本場．ダブロンで本場を受け取らない人には 0 を渡す */
  readonly honba: number;
  /** 供託のリーチ棒の本数．受け取らない人には 0 を渡す */
  readonly deposits: number;
  readonly liability?: Liability;
}

const ceil100 = (n: number): number => Math.ceil(n / 100) * 100;

/**
 * 和了者は +，支払う人は -．増減の合計は，場から受け取る供託の分(本数 × 1000)になる．
 */
export function winPayment(input: WinPaymentInput): Deltas {
  const { base, winner, dealer, loser, honba, deposits, liability } = input;
  if (loser === winner || liability?.seat === winner) throw new Error('和了者は支払う側になれません');
  const deltas: [number, number, number, number] = [0, 0, 0, 0];
  const pay = (from: Seat, amount: number) => {
    deltas[from] -= amount;
    deltas[winner] += amount;
  };

  const liableBase = liability ? YAKUMAN_BASE * liability.units : 0;
  if (liableBase > base) throw new Error('責任払いの対象が和了の点数を超えています');
  const normalBase = base - liableBase;
  const whole = winner === dealer ? 6 : 4; // 1人が全額を払うときの倍率

  // 責任払いの対象ではない部分
  if (normalBase > 0) {
    if (loser !== null) {
      pay(loser, ceil100(normalBase * whole));
    } else {
      for (const seat of [0, 1, 2, 3] as const) {
        if (seat !== winner) pay(seat, ceil100(normalBase * (winner === dealer || seat === dealer ? 2 : 1)));
      }
    }
  }

  if (liability) {
    const amount = liableBase * whole;
    if (loser === null || loser === liability.seat) {
      pay(liability.seat, amount);
    } else {
      pay(liability.seat, amount / 2);
      pay(loser, amount / 2);
    }
    pay(liability.seat, honba * 300);
  } else if (loser !== null) {
    pay(loser, honba * 300);
  } else {
    for (const seat of [0, 1, 2, 3] as const) if (seat !== winner) pay(seat, honba * 100);
  }

  deltas[winner] += deposits * 1000;
  return deltas;
}
