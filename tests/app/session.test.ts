import { describe, expect, it } from 'vitest';
import { level1 } from '../../src/ai/level1.ts';
import { GameSession, HUMAN } from '../../src/app/session.ts';
import { createRandom, seedFrom } from '../../src/core/random.ts';
import { createRandomAgent } from '../../src/sim/random-agent.ts';

const session = (name: string) =>
  new GameSession({ start: { length: 'tonpu', seed: seedFrom(name) }, opponents: [level1, level1, level1], wait: async () => {} });

/** 人間の代わりに，画面と同じ情報だけを使って操作する */
function autoplay(s: GameSession, name: string) {
  const agent = createRandomAgent(createRandom(seedFrom(name)), 0.9, 0.4);
  const log = { asked: 0, rounds: 0, called: 0 };
  s.subscribe(() => {
    const snap = s.getSnapshot();
    if (snap.roundOver) {
      log.rounds++;
      queueMicrotask(() => s.next());
    } else if (snap.legal.length > 0) {
      log.asked++;
      if (snap.legal.some((a) => a.type === 'pon' || a.type === 'chi')) log.called++;
      queueMicrotask(async () => s.act(await agent.decide(snap.view, snap.legal)));
    }
  });
  return log;
}

describe('GameSession', () => {
  it('人間役の操作で，終局まで進む', async () => {
    for (let i = 0; i < 5; i++) {
      const s = session(`s${i}`);
      const log = autoplay(s, `human${i}`);
      await s.run();
      const snap = s.getSnapshot();
      expect(snap.error).toBeNull();
      expect(snap.finished).toBe(true);
      expect(snap.view.standings).toHaveLength(4);
      expect(log.rounds).toBeGreaterThan(0);
      expect(log.asked).toBeGreaterThan(5);
    }
  });
  it('画面に渡す視点は常に人間の席で，合法手は自分の番だけ入る', async () => {
    const s = session('seat');
    autoplay(s, 'x');
    s.subscribe(() => {
      const { view, legal, roundOver } = s.getSnapshot();
      expect(view.seat).toBe(HUMAN);
      if (roundOver) expect(legal).toEqual([]);
    });
    await s.run();
    expect(s.getSnapshot().error).toBeNull();
  });
  it('鳴きなしの設定では，ポンやチーを尋ねない', async () => {
    const s = session('skip');
    s.skipCalls = true;
    s.subscribe(() => {
      const { legal } = s.getSnapshot();
      if (legal.some((a) => a.type === 'pon' || a.type === 'chi' || a.type === 'daiminkan')) {
        expect(legal.map((a) => a.type)).toContain('ron');
      }
    });
    autoplay(s, 'y');
    await s.run();
    expect(s.getSnapshot().error).toBeNull();
  });
  it('不正な操作は，説明を出して止まる．連打は無視する', async () => {
    const s = session('bad');
    s.act({ type: 'ron' }); // まだ求められていない
    s.subscribe(() => {
      if (s.getSnapshot().legal.length > 0) {
        s.act({ type: 'discard', tile: 999 });
        s.act({ type: 'discard', tile: 998 });
      }
    });
    await s.run();
    expect(s.getSnapshot().error).toContain('999');
  });

  it.each(['finishGame', 'continueGame'] as const)('オーラスの親のあがり止め: %s', async (choice) => {
    const s = session('stop5'); // 人間役が最終局の親で和了し，1位になる seed
    let asked = 0;
    let askedAgain = false; // 続行を選んだ直後に，同じ局の結果をもう一度確認させていないか
    let justContinued = false;
    s.subscribe(() => {
      const { view, legal, roundOver } = s.getSnapshot();
      if (roundOver) {
        askedAgain ||= justContinued;
        queueMicrotask(() => s.next());
      } else if (legal.some((a) => a.type === 'finishGame')) {
        asked++;
        expect(view.phase.type).toBe('ended');
        justContinued = true;
        queueMicrotask(() => s.act({ type: choice }));
      } else if (legal.length > 0) {
        justContinued = false;
        const action = level1.decide(view, legal);
        queueMicrotask(async () => s.act(await action));
      }
    });
    await s.run();
    expect(s.getSnapshot()).toMatchObject({ error: null, finished: true });
    expect(asked).toBeGreaterThanOrEqual(1);
    if (choice === 'continueGame') expect(askedAgain).toBe(false);
  });
});
