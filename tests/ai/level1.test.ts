import { describe, expect, it } from 'vitest';
import { rankDiscards, visibleCounts } from '../../src/ai/efficiency.ts';
import { level1 } from '../../src/ai/level1.ts';
import { formatKind, parseKind } from '../../src/core/notation.ts';
import { seedFrom } from '../../src/core/random.ts';
import { isRed, kindOf } from '../../src/core/tiles.ts';
import { viewFor } from '../../src/engine/view.ts';
import { playGame } from '../../src/sim/play.ts';
import { gameWith, river, Table, type Rig } from '../engine/table.ts';

const decide = (t: Table, seat: 0 | 1 | 2 | 3 = 0) => level1.decide(viewFor(gameWith(t.r), seat), t.actions(seat));
const played = (t: Table) => {
  const a = decide(t) as { type: string; tile: number };
  return `${a.type} ${formatKind(kindOf(a.tile))}`;
};
const at = (hand: string, draw: string, rig: Rig = {}) =>
  new Table({ hands: [hand], draws: draw, dora: '4z', ...rig }).patch({ interrupted: true });

describe('レベル1の打牌', () => {
  it('孤立した字牌から捨てる', () => expect(played(at('123567m34p67s99s4z', '9m'))).toBe('discard 4z'));
  it('受け入れの多い形を残す', () => {
    // 567m 345p 678s 99s が完成．残る 12m と 4m では，辺張3m と嵌張3m で枚数は同じ．
    // 1m を捨てると 24m(3m待ち)，4m なら 12m(3m待ち)，2m なら待ちがない
    expect(['riichi 1m', 'riichi 4m']).toContain(played(at('12567m345p678s99s', '4m')));
    // 両面と嵌張なら，両面を残す: 67s と 79s が作れる 679s から 9s を捨てる
    expect(played(at('123567m345p679s1z', '1z'))).toBe('riichi 9s');
  });
  it('テンパイしたら必ずリーチする', () => expect(played(at('123567m345p67s99s', '1z'))).toBe('riichi 1z'));
  it('和了できれば必ず和了する', () => {
    expect(decide(at('123567m345p67s99s', '8s')).valueOf()).toEqual({ type: 'tsumo' });
    const t = new Table({ hands: ['', '123567m345p67s99s'], draws: '8s' }).put(0, '8s');
    expect(decide(t, 1)).toEqual({ type: 'ron' });
  });
  it('鳴かない', () => {
    const t = new Table({ hands: ['', '555z'], draws: '5z' }).put(0, '5z');
    expect(t.types(1)).toContain('pon');
    expect(decide(t, 1)).toEqual({ type: 'pass' });
  });
  it('赤5と普通の5があれば，普通の5を捨てる', () => {
    const view = viewFor(gameWith(at('055m123p123789s1z', '1z').r), 0);
    const fives = view.own.hand.filter((t) => kindOf(t) === parseKind('5m'));
    expect(fives.filter(isRed)).toHaveLength(1);
    for (const order of [fives, [...fives].reverse()]) expect(isRed(rankDiscards(view, order)[0].tile)).toBe(false);
  });
});

it('見えている枚数には，手牌，副露，河，ドラ表示牌を重複なく数える', () => {
  // 席0が捨てた 8s を席2がポン(8s3枚)．席1の河に 9m．自分の手に 9m が1枚．表示牌 9m
  const t = new Table({ hands: ['9m', '', '88s1z'], draws: '8s', dora: '9m' }).discard(0, '8s', { 2: 'pon' });
  t.patch({}, { 1: { river: river('9m').map((d) => ({ ...d, tile: 35 })) } });
  const visible = visibleCounts(viewFor(gameWith(t.r), 0));
  expect(visible[parseKind('8s')]).toBe(3);
  expect(visible[parseKind('9m')]).toBe(3);
});

it('レベル1同士の5対局が，整合性検査を通って終わる', { timeout: 60_000 }, async () => {
  for (let i = 0; i < 5; i++) {
    const g = await playGame({ agents: [level1, level1, level1, level1], seed: seedFrom(`L1/${i}`), length: 'hanchan' });
    expect(g.status).toBe('finished');
  }
});
