/**
 * 向聴数(テンパイまでに必要な有効牌の枚数)と受け入れ．
 * -1:和了形  0:テンパイ  1:一向聴 …
 *
 * 考え方: 完成形まであと何枚足りないかを色ごとに求めて足し合わせる．
 * 完成形に不足する枚数の最小値から1を引いたものが向聴数になる．
 * 色ごとの結果は何度も再利用できるので，表に保存して高速化する．
 */
import { KIND_COUNT, YAOCHU_KINDS, type Counts, type Kind } from './tiles.ts';

/** cost[m * 2 + h]: 面子 m 個と雀頭 h 個を作るのに不足する枚数の最小値 */
type CostTable = readonly number[];
const INF = 99;
const SIZE = 10;
const cache = new Map<number, CostTable>();

/** suit 番目の色の表．字牌(suit=3)では順子を作らない */
function suitCost(counts: Counts, suit: number): CostTable {
  const honor = suit === 3;
  const length = honor ? 7 : 9;
  let key = honor ? 1 : 0;
  for (let i = 0; i < length; i++) key = key * 5 + counts[suit * 9 + i];
  if (honor) key = -key; // 数牌の表と区別する
  const hit = cache.get(key);
  if (hit) return hit;

  // 状態: 作った面子の数 m，雀頭 h，1つ前から始まる順子の数 p1，2つ前から始まる順子の数 p2
  const index = (m: number, h: number, p1: number, p2: number) => ((m * 2 + h) * 5 + p1) * 5 + p2;
  let dp = new Array<number>(250).fill(INF);
  dp[0] = 0;
  for (let i = 0; i < length; i++) {
    const next = new Array<number>(250).fill(INF);
    const have = counts[suit * 9 + i];
    const maxRuns = honor || i > 6 ? 0 : 4;
    for (let m = 0; m <= 4; m++)
      for (let h = 0; h <= 1; h++)
        for (let p1 = 0; p1 <= 4; p1++)
          for (let p2 = 0; p1 + p2 <= 4; p2++) {
            const cost = dp[index(m, h, p1, p2)];
            if (cost === INF) continue;
            for (let triplet = 0; triplet <= 1; triplet++)
              for (let pair = 0; pair <= 1 - h; pair++)
                for (let runs = 0; runs <= maxRuns; runs++) {
                  // 完成形で使う枚数．同じ牌は4枚しかない
                  const need = triplet * 3 + pair * 2 + runs + p1 + p2;
                  const m2 = m + triplet + runs;
                  if (need > 4 || m2 > 4) break;
                  const at = index(m2, h + pair, runs, p1);
                  next[at] = Math.min(next[at], cost + Math.max(0, need - have));
                }
          }
    dp = next;
  }
  const table: number[] = [];
  for (let m = 0; m <= 4; m++) for (let h = 0; h <= 1; h++) table.push(dp[index(m, h, 0, 0)]);
  cache.set(key, table);
  return table;
}

function merge(a: CostTable, b: CostTable): number[] {
  const out = new Array<number>(SIZE).fill(INF);
  for (let i = 0; i < SIZE; i++)
    for (let j = 0; j < SIZE; j++) {
      const m = (i >> 1) + (j >> 1);
      const h = (i & 1) + (j & 1);
      if (m <= 4 && h <= 1) out[m * 2 + h] = Math.min(out[m * 2 + h], a[i] + b[j]);
    }
  return out;
}

/** 4面子1雀頭の形に対する向聴数 */
export function standardShanten(counts: Counts, meldCount: number): number {
  let acc: CostTable = suitCost(counts, 0);
  for (let suit = 1; suit < 4; suit++) acc = merge(acc, suitCost(counts, suit));
  return acc[(4 - meldCount) * 2 + 1] - 1;
}

export function chiitoitsuShanten(counts: Counts): number {
  let kinds = 0;
  let pairs = 0;
  for (const c of counts) {
    if (c > 0) kinds++;
    if (c > 1) pairs++;
  }
  // 同じ牌4枚を2対子とは数えないので，種類が7に足りない分も必要になる
  return 6 - pairs + Math.max(0, 7 - kinds);
}

export function kokushiShanten(counts: Counts): number {
  const kinds = YAOCHU_KINDS.filter((k) => counts[k] > 0).length;
  const pair = YAOCHU_KINDS.some((k) => counts[k] > 1) ? 1 : 0;
  return 13 - kinds - pair;
}

/** 3つの和了形のうち，最も近いものへの向聴数 */
export function shanten(counts: Counts, meldCount: number): number {
  const standard = standardShanten(counts, meldCount);
  return meldCount > 0 ? standard : Math.min(standard, chiitoitsuShanten(counts), kokushiShanten(counts));
}

/** 引くと向聴数が減る牌の種類(受け入れ)．打牌後の枚数(3n+1枚)を渡す */
export function acceptance(counts: Counts, meldCount: number): Kind[] {
  const now = shanten(counts, meldCount);
  const work = [...counts];
  const kinds: Kind[] = [];
  for (let k = 0; k < KIND_COUNT; k++) {
    if (work[k] >= 4) continue;
    work[k]++;
    if (shanten(work, meldCount) < now) kinds.push(k);
    work[k]--;
  }
  return kinds;
}
