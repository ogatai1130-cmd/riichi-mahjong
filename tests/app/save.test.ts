import { describe, expect, it } from 'vitest';
import { level1 } from '../../src/ai/level1.ts';
import { level2 } from '../../src/ai/level2.ts';
import { parseGame, serializeGame } from '../../src/app/save.ts';
import { GameSession, type SessionOptions } from '../../src/app/session.ts';
import { seedFrom } from '../../src/core/random.ts';
import { applyAction, createGame, pendingDecisions } from '../../src/engine/game.ts';
import type { GameState } from '../../src/engine/state.ts';

/** 人間役もレベル1が打つので，同じ局面からは必ず同じ結果になる */
async function play(start: SessionOptions['start']) {
  const saves: (string | null)[] = [];
  const s = new GameSession({
    start, opponents: [level2, level1, level2], wait: async () => {}, onSave: (data) => saves.push(data),
  });
  s.subscribe(() => {
    const { view, legal, roundOver } = s.getSnapshot();
    if (roundOver) queueMicrotask(() => s.next());
    else if (legal.length > 0) queueMicrotask(async () => s.act(await level1.decide(view, legal)));
  });
  await s.run();
  expect(s.getSnapshot().error).toBeNull();
  return { saves, view: s.getSnapshot().view };
}

describe('途中保存', () => {
  it('どの時点の保存も読め，再開すると中断しなかった場合と同じ結果になる', { timeout: 60_000 }, async () => {
    const { saves, view } = await play({ length: 'tonpu', seed: seedFrom('save') });
    expect(saves.at(-1)).toBeNull(); // 終局したら続きは残さない
    const texts = saves.slice(0, -1) as string[];
    expect(texts.length).toBeGreaterThan(100);
    const games = texts.map(parseGame);
    games.forEach((g, i) => expect(serializeGame(g!)).toBe(texts[i]));
    // 局の途中，返答待ち，局の終わりを含むように選ぶ
    const statuses = new Set(games.map((g) => (g!.status === 'playing' ? g!.round.phase.type : g!.status)));
    expect([...statuses]).toEqual(expect.arrayContaining(['turn', 'reaction', 'roundOver']));
    const picks = new Set([0, 1, games.findIndex((g) => g!.status === 'roundOver'), games.findIndex((g) => g!.round.phase.type === 'reaction')]);
    for (let i = 0; i < games.length; i += Math.ceil(games.length / 12)) picks.add(i);
    for (const i of picks) expect((await play(games[i]!)).view).toEqual(view);
  });

  it('保存を読み直しても，状態は1つも失われない', () => {
    let g = createGame({ length: 'hanchan', seed: seedFrom('strict') });
    for (let i = 0; i < 40 && g.status === 'playing'; i++) {
      const { seat, actions } = pendingDecisions(g)[0];
      g = applyAction(g, seat, actions.find((a) => a.type === 'pon' || a.type === 'pass') ?? actions[0]);
      expect(parseGame(serializeGame(g))).toStrictEqual(g);
    }
  });

  it('壊れた保存，別の版，終局済みの対局は読み込まない', () => {
    const game = createGame({ length: 'tonpu', seed: seedFrom('broken') });
    const wrap = (g: unknown, version = 1) => JSON.stringify({ version, game: g });
    expect(parseGame(wrap(game))).not.toBeNull();
    expect(parseGame('')).toBeNull();
    expect(parseGame('null')).toBeNull();
    expect(parseGame(serializeGame(game).slice(0, -20))).toBeNull();
    expect(parseGame(wrap(game, 0))).toBeNull();
    expect(parseGame(wrap({ ...game, status: 'finished' }))).toBeNull();
    const lost: GameState = structuredClone(game);
    lost.round.players[1].hand.pop();
    expect(parseGame(wrap(lost))).toBeNull();
    const { round: _, ...noRound } = game;
    expect(parseGame(wrap(noRound))).toBeNull();
  });

  it('対局をやめた後は，保存を書き換えない', async () => {
    const saves: unknown[] = [];
    const s = new GameSession({
      start: { length: 'tonpu', seed: seedFrom('stop') }, opponents: [level1, level1, level1],
      wait: async () => {}, onSave: (d) => saves.push(d),
    });
    s.subscribe(() => {
      if (s.getSnapshot().legal.length > 0) s.stop();
    });
    void s.run();
    await new Promise((r) => setTimeout(r, 50));
    const count = saves.length;
    s.act({ type: 'discard', tile: 0 });
    await new Promise((r) => setTimeout(r, 20));
    expect(saves).toHaveLength(count);
  });
});
