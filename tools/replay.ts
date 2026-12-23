/**
 * 1局の流れを文字で表示する．進行の確認用．
 * 使い方: npm run replay -- [番号=1]
 */
import { formatTiles } from '../src/core/notation.ts';
import { createRandom, seedFrom } from '../src/core/random.ts';
import { applyAction, createGame, pendingDecisions } from '../src/engine/game.ts';
import type { Action, Seat } from '../src/engine/public.ts';
import { viewFor } from '../src/engine/view.ts';
import { createRandomAgent } from '../src/sim/random-agent.ts';

const id = process.argv[2] ?? '1';
const agent = createRandomAgent(createRandom(seedFrom(`replay/${id}`)), 0.95, 0.3);
let g = createGame({ length: 'tonpu', seed: seedFrom(id) });
const name = (s: Seat) => `${'東南西北'[(s - g.round.dealer + 4) % 4]}家`;
const signed = (deltas: readonly number[]) =>
  [0, 1, 2, 3].map((i) => ((g.round.dealer + i) % 4) as Seat).map((s) => `${name(s)} ${deltas[s] > 0 ? '+' : ''}${deltas[s]}`).join('，');

const LABELS: Partial<Record<Action['type'], string>> = {
  tsumo: 'ツモ', ron: 'ロン', nineTerminals: '九種九牌', pon: 'ポン', chi: 'チー', daiminkan: '大明槓',
};

console.log(`東1局  ドラ表示牌 ${formatTiles([g.round.wall.doraIndicators[0]])}`);
for (let i = 0; i < 4; i++) {
  const s = ((g.round.dealer + i) % 4) as Seat;
  const { hand } = g.round.players[s];
  console.log(`  ${name(s)}の配牌 ${formatTiles(hand.slice(0, 13))}`);
}
while (g.status === 'playing') {
  for (const { seat, actions } of pendingDecisions(g)) {
    const view = viewFor(g, seat);
    const action = await agent.decide(view, actions);
    if (action.type === 'discard' || action.type === 'riichi') {
      const drawn = view.own.drawn === null ? '' : `${formatTiles([view.own.drawn])} を引き，`;
      console.log(`${name(seat)}: ${drawn}${action.type === 'riichi' ? 'リーチして ' : ''}${formatTiles([action.tile])} を捨てる`);
    } else if (action.type === 'ankan' || action.type === 'kakan') {
      console.log(`${name(seat)}: ${action.type === 'ankan' ? '暗槓' : '加槓'}`);
    } else if (action.type !== 'pass') {
      console.log(`${name(seat)}: ${LABELS[action.type]}`);
    }
    g = applyAction(g, seat, action);
  }
}
const phase = g.round.phase;
if (phase.type === 'ended') {
  const { result } = phase;
  console.log('── 結果 ──');
  if (result.type === 'win') {
    for (const w of result.wins) {
      const melds = g.round.players[w.seat].melds.map((m) => ` [${formatTiles(m.tiles)}]`).join('');
      const { yaku, yakuman, dora, fu, han, limit } = w.result;
      const names = [...yaku.map((y) => `${y.name}${y.han}`), ...yakuman];
      const extra = dora.dora + dora.red + dora.ura;
      console.log(`${name(w.seat)}の和了  ${formatTiles(w.concealed)}${melds}  和了牌 ${formatTiles([w.winTile])}`);
      console.log(`  ${names.join('，')}${extra ? `，ドラ${extra}` : ''}  ${han ? `${fu.fu}符${han}翻` : ''} ${limit ?? ''}`);
    }
  } else if (result.type === 'exhaustive') {
    const tenpai = result.tenpaiHands.flatMap((h, s) => (h ? [name(s as Seat)] : []));
    console.log(`荒牌流局  テンパイ: ${tenpai.join('，') || 'なし'}${result.nagashi.length ? '  流し満貫あり' : ''}`);
  } else {
    console.log(`途中流局  ${result.reason}`);
  }
  console.log(`点の移動  ${signed(result.deltas)}`);
}
