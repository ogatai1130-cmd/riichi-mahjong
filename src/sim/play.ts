/** 4人の打ち手で1対局を最後まで進める．画面を使わない． */
import type { Agent } from '../ai/agent.ts';
import type { Seed } from '../core/random.ts';
import { advance, applyAction, createGame, pendingDecisions } from '../engine/game.ts';
import { checkInvariants } from '../engine/invariants.ts';
import type { GameLength, GameState } from '../engine/state.ts';
import { viewFor } from '../engine/view.ts';

/** 通常の対局では届かない手数．超えたら無限に続く不具合とみなす */
const MAX_STEPS = 50_000;

export async function playGame(options: {
  agents: readonly Agent[];
  seed: Seed;
  length: GameLength;
  /** 局が終わるたびに，次へ進む前の状態を受け取る */
  onRoundEnd?: (g: GameState) => void;
}): Promise<GameState> {
  let g = createGame(options);
  checkInvariants(g);
  for (let step = 0; g.status !== 'finished'; step++) {
    if (step > MAX_STEPS) throw new Error(`対局が終わりません (seed=${options.seed.join()})`);
    if (g.status === 'roundOver') {
      options.onRoundEnd?.(g);
      g = advance(g);
    } else {
      // 同じ牌への反応は，互いの返答を知らない状態で全員に決めさせる
      const decisions = pendingDecisions(g);
      const chosen = await Promise.all(
        decisions.map(async (d) => ({ ...d, action: await options.agents[d.seat].decide(viewFor(g, d.seat), d.actions) })),
      );
      for (const { seat, action } of chosen) {
        g = applyAction(g, seat, action);
        checkInvariants(g);
      }
      if (g.status === 'finished') options.onRoundEnd?.(g); // あがり止め
    }
    if (g.status !== 'roundOver') checkInvariants(g);
  }
  return g;
}
