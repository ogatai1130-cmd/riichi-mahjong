/**
 * レベル1とレベル2を2人ずつ対戦させて，強さを比べるコマンド．
 * 同じ配牌で席を入れ替えた対局も行い，配牌の運の差を打ち消す．
 * 使い方: npm run compare -- [配牌の組数=50] [seed の名前=compare]
 */
import { level1 } from '../ai/level1.ts';
import { level2 } from '../ai/level2.ts';
import { seedFrom } from '../core/random.ts';
import { playGame } from './play.ts';

const pairs = Number(process.argv[2] ?? 50);
const name = process.argv[3] ?? 'compare';
if (!Number.isInteger(pairs) || pairs <= 0) throw new Error('組数は正の整数で指定してください');

const blank = () => ({ games: 0, rank: 0, points: 0, first: 0, last: 0, rounds: 0, wins: 0, winPoints: 0, dealIns: 0, lossPoints: 0, riichi: 0, called: 0 });
const stats = [blank(), blank()];
/** 席ごとのレベル(0:レベル1，1:レベル2)．互いに逆の並びを組にする */
const SEATINGS = [[0, 1, 0, 1], [1, 0, 1, 0]] as const;
const diffs: number[] = [];

for (let i = 0; i < pairs; i++) {
  let level2Rank = 0;
  for (const seating of SEATINGS) {
    const g = await playGame({
      agents: seating.map((l) => [level1, level2][l]),
      seed: seedFrom(`${name}/${i}`),
      length: 'hanchan',
      onRoundEnd: ({ round }) => {
        const result = round.phase.type === 'ended' ? round.phase.result : null;
        seating.forEach((level, seat) => {
          const s = stats[level];
          const p = round.players[seat];
          s.rounds++;
          if (p.riichi !== 'none') s.riichi++;
          if (p.melds.some((m) => m.type !== 'ankan')) s.called++;
          if (result?.type !== 'win') return;
          const win = result.wins.find((w) => w.seat === seat);
          if (win) {
            s.wins++;
            s.winPoints += win.deltas[seat];
          }
          if (result.loser === seat) {
            s.dealIns++;
            s.lossPoints -= result.deltas[seat];
          }
        });
      },
    });
    for (const { seat, rank, points } of g.standings!) {
      const s = stats[seating[seat]];
      s.games++;
      s.rank += rank;
      s.points += points;
      if (rank === 1) s.first++;
      if (rank === 4) s.last++;
      if (seating[seat] === 1) level2Rank += rank / 4;
    }
  }
  diffs.push(level2Rank);
}

const percent = (a: number, b: number) => `${((100 * a) / b).toFixed(1)}%`;
console.log(`${pairs * 2}半荘(${pairs}組の配牌で席を入れ替え)`);
stats.forEach((s, level) => {
  console.log(
    `レベル${level + 1}: 平均順位 ${(s.rank / s.games).toFixed(3)}  成績 ${(s.points / s.games).toFixed(1)}  1位 ${percent(s.first, s.games)}  4位 ${percent(s.last, s.games)}\n` +
    `  和了率 ${percent(s.wins, s.rounds)}  平均和了点 ${Math.round(s.winPoints / s.wins)}  放銃率 ${percent(s.dealIns, s.rounds)}  平均放銃点 ${Math.round(s.lossPoints / s.dealIns)}` +
    `  リーチ率 ${percent(s.riichi, s.rounds)}  副露率 ${percent(s.called, s.rounds)}`,
  );
});
const mean = diffs.reduce((a, b) => a + b, 0) / diffs.length;
const error = Math.sqrt(diffs.reduce((a, d) => a + (d - mean) ** 2, 0) / (diffs.length - 1) / diffs.length);
console.log(`レベル2の平均順位の95%信頼区間: ${(mean - 1.96 * error).toFixed(3)}〜${(mean + 1.96 * error).toFixed(3)} (同じ強さなら 2.5)`);
