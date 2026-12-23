import { expect, it } from 'vitest';
import { createRandom, seedFrom } from '../../src/core/random.ts';
import { createGame } from '../../src/engine/game.ts';
import { checkInvariants } from '../../src/engine/invariants.ts';
import { INITIAL_SCORE } from '../../src/engine/state.ts';
import { playGame } from '../../src/sim/play.ts';
import { createRandomAgent } from '../../src/sim/random-agent.ts';

const play = (id: string) => {
  const random = createRandom(seedFrom(`agent/${id}`));
  const agents = [0, 1, 2, 3].map(() => createRandomAgent(random, 0.8, 0.3));
  return playGame({ agents, seed: seedFrom(id), length: 'hanchan' });
};

it('無作為の20対局が，1手ごとの整合性検査を通って終わる', { timeout: 60_000 }, async () => {
  for (let i = 0; i < 20; i++) {
    const g = await play(`test/${i}`);
    expect(g.standings!.map((s) => s.score).reduce((a, b) => a + b)).toBe(INITIAL_SCORE * 4);
    expect(g.round.deposits).toBe(0);
  }
});

it('同じ seed の対局は，最後まで同じ結果になる', { timeout: 60_000 }, async () => {
  expect(await play('same')).toEqual(await play('same'));
});

it('整合性検査は，壊れた状態を見逃さない', () => {
  const g = createGame({ length: 'tonpu', seed: seedFrom('broken') });
  const { round } = g;
  const withHand = (change: (hand: number[]) => number[]) => ({
    ...g, round: { ...round, players: round.players.map((p, i) => (i === 1 ? { ...p, hand: change(p.hand) } : p)) },
  });
  expect(() => checkInvariants(g)).not.toThrow();
  expect(() => checkInvariants({ ...g, round: { ...round, scores: [25100, 25000, 25000, 25000] } })).toThrow('合計');
  expect(() => checkInvariants({ ...g, round: { ...round, scores: [25050, 24950, 25000, 25000] } })).toThrow('100の倍数');
  expect(() => checkInvariants(withHand((h) => h.slice(1)))).toThrow('過不足');
  expect(() => checkInvariants(withHand((h) => [h[1], ...h.slice(1)]))).toThrow('過不足');
});
