/**
 * seed 付きの擬似乱数(sfc32)．
 * Math.random は seed を指定できず，同じ局を再現できないので使わない．
 * 内部状態が128ビットあるため，32ビットの乱数より多くの種類の山を作れる．
 */
export type Seed = readonly [number, number, number, number];

export interface Random {
  /** 0 以上 n 未満の整数を一様に返す */
  int(n: number): number;
}

export function createRandom(seed: Seed): Random {
  let [a, b, c, d] = seed.map((x) => x | 0) as [number, number, number, number];
  const next = (): number => {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  };
  // 似た seed 同士の出力の相関を消すための空回し
  for (let i = 0; i < 20; i++) next();
  return {
    int(n) {
      // 単純な剰余は小さい値に偏るため，端数の範囲に入った値は引き直す
      const limit = Math.floor(2 ** 32 / n) * n;
      let x = next();
      while (x >= limit) x = next();
      return x % n;
    },
  };
}

/** 文字列や番号から seed を作る(FNV-1a)．テストや自動対局で使う */
export function seedFrom(text: string | number): Seed {
  const s = String(text);
  return [0, 1, 2, 3].map((salt) => {
    let h = 0x811c9dc5 ^ salt;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
    return h >>> 0;
  }) as unknown as Seed;
}

/** 元の配列を変えずに，並べ替えた新しい配列を返す(Fisher–Yates 法) */
export function shuffled<T>(items: readonly T[], random: Random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = random.int(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
