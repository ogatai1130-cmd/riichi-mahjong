/** 途中の対局を端末(localStorage)に1つだけ保管する */
import { isAgentId, type AgentId } from '../ai/agents.ts';
import { parseGame } from '../app/save.ts';
import type { GameState } from '../engine/state.ts';

const KEY = 'riichi.match';

export interface SavedMatch {
  readonly cpu: AgentId;
  readonly game: GameState;
}

export function loadMatch(): SavedMatch | null {
  try {
    const { cpu, data } = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { cpu: unknown; data: string };
    const game = parseGame(data);
    return game && isAgentId(cpu) ? { cpu, game } : null;
  } catch {
    return null; // 保存がない，または読めない
  }
}

/** data が null なら消す */
export function storeMatch(cpu: AgentId, data: string | null): void {
  try {
    if (data === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify({ cpu, data }));
  } catch {
    // 保存できない環境でも，対局は続けられる
  }
}
