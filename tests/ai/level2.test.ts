import { describe, expect, it } from 'vitest';
import { dealInRates, safeKinds, threatsIn } from '../../src/ai/danger.ts';
import { visibleCounts } from '../../src/ai/efficiency.ts';
import { level2 } from '../../src/ai/level2.ts';
import { estimateValue, pointsFor } from '../../src/ai/value.ts';
import { formatKind, parseKind, parseTiles } from '../../src/core/notation.ts';
import { seedFrom } from '../../src/core/random.ts';
import { kindOf, type Kind } from '../../src/core/tiles.ts';
import type { Seat } from '../../src/engine/public.ts';
import { viewFor } from '../../src/engine/view.ts';
import { playGame } from '../../src/sim/play.ts';
import { gameWith, river, Table, type Rig } from '../engine/table.ts';

const k = parseKind;
const NONE: ReadonlySet<Kind> = new Set();
/** 見えていない枚数の表．指定しない種類は0枚 */
const unseenOf = (entries: Record<string, number>) => {
  const counts = new Array<number>(34).fill(0);
  for (const [name, n] of Object.entries(entries)) counts[k(name)] = n;
  return counts;
};
const FULL = new Array<number>(34).fill(4);

describe('放銃率の見積もり', () => {
  it('手計算: 2m と 3m が1枚ずつ見えていないとき', () => {
    // 両面 23m(1m・4m待ち) 重み5×1×1，単騎 2m と 3m が 1.4×1 ずつ．合計 7.8
    const rates = dealInRates(unseenOf({ '2m': 1, '3m': 1 }), NONE);
    expect(rates[k('1m')]).toBeCloseTo(5 / 7.8);
    expect(rates[k('4m')]).toBeCloseTo(5 / 7.8);
    expect(rates[k('2m')]).toBeCloseTo(1.4 / 7.8);
    expect(rates[k('5m')]).toBe(0);
  });
  it('手計算: 1m が現物なら，1m・4m 待ちの両面は丸ごと消える', () => {
    const rates = dealInRates(unseenOf({ '2m': 1, '3m': 1 }), new Set([k('1m')]));
    expect(rates[k('1m')]).toBe(0);
    expect(rates[k('4m')]).toBe(0);
    expect(rates[k('3m')]).toBeCloseTo(0.5);
  });
  it('現物は0，筋は無筋より安全', () => {
    const rates = dealInRates(FULL, new Set([k('4m')]));
    expect(rates[k('4m')]).toBe(0);
    expect(rates[k('1m')]).toBeLessThan(rates[k('1p')] / 2);
    expect(rates[k('7m')]).toBeLessThan(rates[k('7p')]);
    // 片筋の 5m は，両側の筋が通っていないので安全とはいえない
    expect(rates[k('5m')]).toBeGreaterThan(rates[k('1m')]);
  });
  it('壁: 8s が4枚見えていれば，9s は両面に当たらない', () => {
    const wall = [...FULL];
    wall[k('8s')] = 0;
    const rates = dealInRates(wall, NONE);
    expect(rates[k('9s')]).toBeLessThan(rates[k('9p')] / 2);
  });
  it('無筋では，中央の牌ほど危険で，字牌は比較的安全', () => {
    const rates = dealInRates(FULL, NONE);
    expect(rates[k('5m')]).toBeGreaterThan(rates[k('2m')]);
    expect(rates[k('2m')]).toBeGreaterThan(rates[k('1z')]);
  });
  it('放銃率の合計は，待ちの種類数の平均になるので1以上2以下', () => {
    const total = dealInRates(FULL, NONE).reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(1);
    expect(total).toBeLessThanOrEqual(2);
  });
});

describe('安全な牌', () => {
  const setup = (riichi: 'riichi' | 'none') => {
    const t = new Table({ hands: ['123567m34p67s99s4z'], draws: '9m' });
    // 席1の河: 1s 2s(ここでリーチ) 3s．席2の河: リーチ前の 7p，リーチ後の 8p．数字は局の中の順番
    const own = river('123s').map((d, i) => ({ ...d, order: [0, 2, 6][i], riichi: riichi !== 'none' && i === 1 }));
    const other = river('78p').map((d, i) => ({ ...d, order: [1, 4][i] }));
    const other2 = river('9p').map((d) => ({ ...d, order: 7 }));
    t.patch({}, { 1: { river: own, riichi }, 2: { river: other }, 3: { river: other2 } });
    const view = viewFor(gameWith(t.r), 0);
    return [...safeKinds(view, view.players[1])].map(formatKind).sort();
  };
  it('リーチ者には，本人の捨て牌と，宣言後にほかの人が通した牌', () => {
    expect(setup('riichi')).toEqual(['1s', '2s', '3s', '8p', '9p']);
  });
  it('リーチしていない人には，本人の捨て牌と，その後の1巡に通った牌だけ', () => {
    expect(setup('none')).toEqual(['1s', '2s', '3s', '9p']);
  });
});

it('点数の目安は，切り上げ前の点数と一致する', () => {
  expect(pointsFor(3, false)).toBe(3840); // 30符3翻の子: 30×2^5×4
  expect(pointsFor(4, true)).toBe(11520); // 30符4翻の親: 30×2^6×6
  expect(pointsFor(5, false)).toBe(8000);
  expect(pointsFor(3.5, false)).toBe((3840 + 7680) / 2);
});

const at = (hand: string, draw: string, rig: Rig = {}) =>
  new Table({ hands: [hand], draws: draw, dora: '4z', ...rig }).patch({ interrupted: true });
const decide = (t: Table, seat: Seat = 0) => level2.decide(viewFor(gameWith(t.r), seat), t.actions(seat));
const played = (t: Table) => {
  const a = decide(t) as { type: string; tile: number };
  return `${a.type} ${formatKind(kindOf(a.tile))}`;
};
/** 席1が，指定した河でリーチしている状態にする．最後の牌が宣言牌 */
const facingRiichi = (t: Table, tiles: string) => {
  const list = river(tiles);
  return t.patch({}, { 1: { riichi: 'riichi', river: list.map((d, i) => ({ ...d, riichi: i === list.length - 1 })) } });
};

describe('レベル2の打牌', () => {
  it('だれも攻めていなければ，孤立した字牌から捨てる', () => {
    expect(played(at('123567m34p67s99s4z', '9m'))).toBe('discard 4z');
  });
  it('遠い手でリーチを受けたら，現物を捨てて降りる', () => {
    // 4向聴ほどのばらばらの手．現物は 6m だけ
    expect(played(facingRiichi(at('1469m258p37s1235z', '8s'), '96m'))).toMatch(/discard [69]m/);
  });
  it('高い手でテンパイしていれば，リーチを受けても攻める', () => {
    // 234m 234p 234s 6p6p 67s で 5s・8s 待ち．断么九，三色，平和にドラ．余った牌は現物でない 9m
    const t = facingRiichi(at('234m234p23467s66p', '9m', { dora: '5p' }), '1z2z');
    expect(played(t)).toMatch(/(riichi|discard) 9m/);
  });
  it('待ちが広く，役のない門前テンパイはリーチする', () => {
    expect(played(at('123567m345p67s99s', '1z'))).toBe('riichi 1z');
  });
  it('捨てて和了できない待ち(フリテン)になる安手では，リーチを受けたら無理をしない', () => {
    const t = facingRiichi(at('123567m999p67s11s', '5p', { dora: '1z' }), '58s');
    t.patch({}, { 0: { river: river('58s') } });
    expect(played(t)).not.toBe('riichi 5p');
  });
  it('和了できれば必ず和了する', () => {
    expect(decide(at('123567m345p67s99s', '8s'))).toEqual({ type: 'tsumo' });
    const t = new Table({ hands: ['', '123567m345p67s99s'], draws: '8s' }).put(0, '8s');
    expect(decide(t, 1)).toEqual({ type: 'ron' });
  });
});

describe('レベル2の鳴き', () => {
  const offered = (hand: string, tile: string, dora: string) =>
    new Table({ hands: ['', hand], draws: tile, dora }).put(0, tile);

  it('役牌とドラがあり，手が進むなら鳴く', () => {
    // 白をポンすると一向聴からテンパイ．ドラの 2p が2枚
    const t = offered('55z22p345m678s46p9m', '5z', '1p');
    expect(t.types(1)).toContain('pon');
    expect(decide(t, 1)).toMatchObject({ type: 'pon' });
  });
  it('鳴いても役が付くテンパイなら鳴く', () => {
    // 1m をチーすると 123m 789p 123s 99s 13p．2p で純全帯么九と三色同順になる
    expect(decide(offered('23m789p123s99s13p4z', '1m', '3z'), 1)).toMatchObject({ type: 'chi' });
  });
  it('鳴くと役がなくなる手では鳴かない', () => {
    // 1m をチーすると 123m 789p 456s 99s 13p のテンパイ．2p で完成しても役が付かない
    const t = offered('23m789p456s99s13p4z', '1m', '3z');
    expect(t.types(1)).toContain('chi');
    expect(decide(t, 1)).toEqual({ type: 'pass' });
  });
  it('役の見込みのない鳴いた手の価値は0', () => {
    const t = offered('23m789p456s99s13p4z', '1m', '3z');
    const view = viewFor(gameWith(t.r), 1);
    const [x, y, z] = parseTiles('123m');
    const melds = [{ type: 'chi' as const, tiles: [x, y, z], from: 0 as Seat, calledTile: x }];
    expect(estimateValue(view, parseTiles('789p45699s13p'), melds, 1, visibleCounts(view).map((n) => 4 - n))).toBe(0);
  });
});

it('脅威: リーチ者はテンパイ確実，何もしていない人は低い', () => {
  const t = facingRiichi(at('123567m34p67s99s4z', '9m'), '19p');
  const view = viewFor(gameWith(t.r), 0);
  const [riichi, quiet] = threatsIn(view, visibleCounts(view).map((n) => 4 - n));
  expect(riichi.tenpai).toBe(1);
  expect(quiet.tenpai).toBeLessThan(0.1);
  expect(riichi.loss).toBeGreaterThan(quiet.loss);
});

it('レベル2同士の5対局が，整合性検査を通って終わる', { timeout: 60_000 }, async () => {
  for (let i = 0; i < 5; i++) {
    const g = await playGame({ agents: [level2, level2, level2, level2], seed: seedFrom(`L2/${i}`), length: 'hanchan' });
    expect(g.status).toBe('finished');
  }
});
