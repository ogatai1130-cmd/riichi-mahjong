/**
 * 自動対局のコマンド．1手ごとに整合性を検査し，結果を集計する．
 * 使い方: npm run sim -- [局数=1000] [打ち手=level1|level2|random] [seed の名前=default]
 */
import type { Agent } from '../ai/agent.ts';
import { AGENTS, isAgentId } from '../ai/agents.ts';
import { createRandom, seedFrom } from '../core/random.ts';
import type { RoundResult } from '../engine/public.ts';
import { playGame } from './play.ts';
import { createRandomAgent } from './random-agent.ts';

const target = Number(process.argv[2] ?? 1000);
const player = process.argv[3] ?? 'level1';
const name = process.argv[4] ?? 'default';
if (!Number.isInteger(target) || target <= 0) throw new Error('局数は正の整数で指定してください');

/** 対局ごとの4人の打ち手 */
function agentsFor(id: string): Agent[] {
  if (isAgentId(player)) return [0, 1, 2, 3].map(() => AGENTS[player]);
  if (player !== 'random') throw new Error(`打ち手がありません: ${player}`);
  // 打ち方の偏りを対局ごとに変え，広い範囲の局面を通す
  const random = createRandom(seedFrom(`agent/${id}`));
  return [0, 1, 2, 3].map(() => createRandomAgent(random, 0.5 + random.int(6) / 10, random.int(5) / 10));
}

const counts = new Map<string, number>();
const count = (key: string): void => {
  counts.set(key, (counts.get(key) ?? 0) + 1);
};

function record(result: RoundResult): void {
  if (result.type === 'abort') return count(`途中流局 ${result.reason}`);
  if (result.type === 'exhaustive') return count(result.nagashi.length > 0 ? '流し満貫' : '荒牌流局');
  count(result.loser === null ? 'ツモ和了' : result.wins.length === 2 ? 'ダブロン' : 'ロン和了');
  for (const w of result.wins) {
    for (const y of w.result.yaku) count(`役 ${y.name}`);
    for (const y of w.result.yakuman) count(`役 ${y}`);
    if (w.liable !== null) count('責任払い');
  }
}

const started = Date.now();
let rounds = 0;
let games = 0;
while (rounds < target) {
  const id = `${name}/${games}`;
  await playGame({
    agents: agentsFor(id),
    seed: seedFrom(id),
    length: games % 2 === 0 ? 'hanchan' : 'tonpu',
    onRoundEnd: (g) => {
      rounds++;
      if (g.round.phase.type === 'ended') record(g.round.phase.result);
      for (const p of g.round.players) for (const m of p.melds) count(`鳴き ${m.type}`);
      if (g.round.scores.some((s) => s < 0)) count('飛び');
    },
  });
  games++;
}

console.log(`${player}: ${games}対局 ${rounds}局を完了．例外と不整合なし (${((Date.now() - started) / 1000).toFixed(1)}秒)`);
for (const [key, n] of [...counts].sort((a, b) => a[0].localeCompare(b[0], 'ja'))) console.log(`  ${key}: ${n}`);
