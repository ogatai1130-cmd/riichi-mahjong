import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Agent } from '../../src/ai/agent.ts';
import { createRandom, seedFrom, shuffled } from '../../src/core/random.ts';
import { advance, applyAction, createGame, pendingDecisions } from '../../src/engine/game.ts';
import type { PlayerView } from '../../src/engine/public.ts';
import { SEATS, type GameState } from '../../src/engine/state.ts';
import { viewFor } from '../../src/engine/view.ts';
import { createRandomAgent } from '../../src/sim/random-agent.ts';

/** seat から見えない牌(他家の手牌，山，めくられていない表示牌)だけを混ぜ直す */
function reshuffleHidden(g: GameState, seat: number, random: ReturnType<typeof createRandom>): GameState {
  const { round: r } = g;
  const { wall } = r;
  const from = 52 + r.drawCount;
  const hidden = shuffled(
    [
      ...r.players.flatMap((p, s) => (s === seat ? [] : p.hand)),
      ...wall.live.slice(from), ...wall.rinshan.slice(r.kanCount),
      ...wall.doraIndicators.slice(r.doraCount), ...wall.uraIndicators,
    ],
    random,
  );
  const take = (n: number) => hidden.splice(0, n);
  return {
    ...g,
    round: {
      ...r,
      players: r.players.map((p, s) => (s === seat ? p : { ...p, hand: take(p.hand.length) })),
      wall: {
        live: [...wall.live.slice(0, from), ...take(wall.live.length - from)],
        rinshan: [...wall.rinshan.slice(0, r.kanCount), ...take(4 - r.kanCount)],
        doraIndicators: [...wall.doraIndicators.slice(0, r.doraCount), ...take(5 - r.doraCount)],
        uraIndicators: take(5),
      },
      // だれが何を選べるかも，他家の手牌の手がかりになる
      phase:
        r.phase.type === 'reaction'
          ? { ...r.phase, options: r.phase.options.map((o, s) => (s === seat ? o : [])), completes: [false, false, false, false] }
          : r.phase,
    },
  };
}

describe('PlayerView に隠れた情報が含まれない', () => {
  it('見えない牌を入れ替えても，見える局面は変わらない', async () => {
    const random = createRandom(seedFrom('hidden'));
    const agent = createRandomAgent(random, 0.8, 0.4);
    let g = createGame({ length: 'hanchan', seed: seedFrom('view') });
    let checked = 0;
    while (g.status !== 'finished' && checked < 4000) {
      if (g.status === 'roundOver') {
        g = advance(g);
        continue;
      }
      if (g.status === 'playing' && g.round.phase.type !== 'ended') {
        for (const seat of SEATS) {
          const other = reshuffleHidden(g, seat, random);
          // 他人のツモ番に「引いた牌」の番号が漏れないことも，ここで確かめられる
          expect(viewFor(other, seat)).toEqual(viewFor(g, seat));
          checked++;
        }
      }
      for (const d of pendingDecisions(g)) g = applyAction(g, d.seat, await agent.decide(viewFor(g, d.seat), d.actions));
    }
    expect(checked).toBeGreaterThan(1000);
  });

  it('GameState を CPU に渡すとコンパイルエラーになる', () => {
    const agent: Agent = { name: 'x', decide: (_view, legal) => legal[0] };
    const g = createGame({ length: 'tonpu', seed: [1, 2, 3, 4] });
    // 次の2行のエラーが起きなくなると，npm run typecheck が失敗する
    // @ts-expect-error 全情報を持つ GameState は PlayerView ではない
    const a = () => agent.decide(g, []);
    // @ts-expect-error 印のない自作のオブジェクトも渡せない
    const b = (v: Omit<PlayerView, 'own'>) => agent.decide(v, []);
    expect([a, b]).toHaveLength(2);
  });

  it('見える局面を書き換えても，元の状態は変わらない', () => {
    const g = createGame({ length: 'tonpu', seed: [1, 2, 3, 4] });
    const before = structuredClone(g);
    const v = viewFor(g, 0) as unknown as { own: { hand: number[] }; players: { river: unknown[] }[]; doraIndicators: number[] };
    v.own.hand.length = 0;
    v.players[1].river.push('x');
    v.doraIndicators.push(1);
    expect(g).toEqual(before);
  });
});

describe('フォルダ間の依存の向き', () => {
  const importsOf = (dir: string) =>
    readdirSync(`src/${dir}`, { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.tsx?$/.test(f))
      .flatMap((f) =>
        // import 文と export … from 文，動的な import() だけを拾う
        [...readFileSync(`src/${dir}/${f}`, 'utf8').matchAll(/^(?:import|export)\b[^;]*?\bfrom\s+'([^']+)'|\bimport\s*\(?\s*'([^']+)'/gm)]
          .map((m) => m[1] ?? m[2]),
      );
  it.each([
    ['core', /^\.\//],
    ['engine', /^(\.\/|\.\.\/core\/)/],
    ['ai', /^(\.\/|\.\.\/core\/|\.\.\/engine\/public\.ts$)/], // 全情報を持つ state.ts などは使えない
  ])('%s は許可した場所だけを import する', (dir, allowed) => {
    const imports = importsOf(dir);
    expect(imports.length).toBeGreaterThan(0);
    expect(imports.filter((i) => !allowed.test(i))).toEqual([]);
  });
});
