/** 選べる CPU の一覧．新しい AI は，Agent を実装してここに加える */
import type { Agent } from './agent.ts';
import { level1 } from './level1.ts';
import { level2 } from './level2.ts';

export const AGENTS = { level1, level2 } as const satisfies Record<string, Agent>;
export type AgentId = keyof typeof AGENTS;
export const isAgentId = (id: unknown): id is AgentId => typeof id === 'string' && Object.hasOwn(AGENTS, id);
