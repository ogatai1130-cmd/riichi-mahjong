/** 対局全体の進行．局を順に始め，連荘，本場，終局を判断する． */
import { createRandom, type Seed } from '../core/random.ts';
import type { Wind } from '../core/tiles.ts';
import { createWall } from '../core/wall.ts';
import type { Action, Decision, RoundResult, Seat, Standing } from './public.ts';
import { applyToRound, roundDecisions, startRound } from './round.ts';
import { distance, INITIAL_SCORE, seatAfter, SEATS, type GameLength, type GameState } from './state.ts';

/** 最終成績の計算に使う点数．原点との差を1000点単位にし，順位に応じたウマを加える */
const RETURN_SCORE = 30_000;
const UMA = [20, 10, -10, -20] as const;
/** 25000点持ちの30000点返しで生じる差額(5000点×4人)．1位が受け取る */
const OKA = ((RETURN_SCORE - INITIAL_SCORE) * 4) / 1000;

/** 局ごとに異なる乱数列を，対局の seed から作る */
const randomFor = ([a, b, c, d]: Seed, index: number) => createRandom([a, b, c ^ 0x9e3779b9, (d + index) | 0]);

export function createGame(options: { length: GameLength; seed: Seed }): GameState {
  const { length, seed } = options;
  const initialDealer = randomFor(seed, -1).int(4) as Seat;
  return {
    length,
    seed,
    initialDealer,
    kyoku: 0,
    roundIndex: 0,
    round: startRound({
      wall: createWall(randomFor(seed, 0)),
      dealer: initialDealer,
      roundWind: 0,
      honba: 0,
      deposits: 0,
      scores: SEATS.map(() => INITIAL_SCORE),
    }),
    status: 'playing',
    standings: null,
  };
}

const lastKyoku = (g: GameState): number => (g.length === 'tonpu' ? 3 : 7);

/** 今，選択を求められている席と合法手 */
export function pendingDecisions(g: GameState): readonly Decision[] {
  if (g.status === 'playing') return roundDecisions(g.round);
  if (g.status === 'agariyame') {
    return [{ seat: g.round.dealer, actions: [{ type: 'finishGame' }, { type: 'continueGame' }] }];
  }
  return [];
}

export function applyAction(g: GameState, seat: Seat, action: Action): GameState {
  if (g.status === 'agariyame') {
    if (seat !== g.round.dealer) throw new Error('あがり止めを選べるのは親だけです');
    if (action.type === 'finishGame') return finishGame(g);
    if (action.type === 'continueGame') return { ...g, status: 'roundOver' };
  }
  if (g.status !== 'playing') throw new Error('今は行動を選べません');
  const round = applyToRound(g.round, seat, action);
  if (round.phase.type !== 'ended') return { ...g, round };
  const ended: GameState = { ...g, round, status: 'roundOver' };
  return canStopAsDealer(ended, round.phase.result) ? { ...ended, status: 'agariyame' } : ended;
}

/** 親が続けて親をするか(和了，途中流局，流局時テンパイ) */
function dealerStays(result: RoundResult, dealer: Seat): boolean {
  switch (result.type) {
    case 'win':
      return result.wins.some((w) => w.seat === dealer);
    case 'exhaustive':
      return result.tenpaiHands[dealer] !== null;
    case 'abort':
      return true;
  }
}

const isBust = (g: GameState): boolean => g.round.scores.some((s) => s < 0);

function canStopAsDealer(g: GameState, result: RoundResult): boolean {
  const { dealer, scores } = g.round;
  return (
    g.kyoku === lastKyoku(g) && !isBust(g) && result.type === 'win' &&
    dealerStays(result, dealer) && ranking(scores, g.initialDealer)[0] === dealer
  );
}

/** 局の結果を確認した後に呼び，次の局か終局へ進める */
export function advance(g: GameState): GameState {
  if (g.status !== 'roundOver' || g.round.phase.type !== 'ended') throw new Error('局が終わっていません');
  const { result } = g.round.phase;
  const { dealer, scores, deposits, honba } = g.round;
  const stays = dealerStays(result, dealer);
  if (isBust(g) || (!stays && g.kyoku === lastKyoku(g))) return finishGame(g);

  const kyoku = stays ? g.kyoku : g.kyoku + 1;
  const roundIndex = g.roundIndex + 1;
  return {
    ...g,
    kyoku,
    roundIndex,
    status: 'playing',
    round: startRound({
      wall: createWall(randomFor(g.seed, roundIndex)),
      dealer: stays ? dealer : seatAfter(dealer),
      roundWind: Math.floor(kyoku / 4) as Wind,
      // 子の和了だけが本場を0に戻す．流局では親が流れても1つ増える
      honba: result.type === 'win' && !stays ? 0 : honba + 1,
      deposits,
      scores,
    }),
  };
}

/** 点数の高い順．同点なら起家に近い人を上位にする */
function ranking(scores: readonly number[], initialDealer: Seat): Seat[] {
  return [...SEATS].sort((a, b) => scores[b] - scores[a] || distance(initialDealer, a) - distance(initialDealer, b));
}

function finishGame(g: GameState): GameState {
  const order = ranking(g.round.scores, g.initialDealer);
  // 残った供託は1位が受け取る
  const scores = g.round.scores.map((s, i) => (i === order[0] ? s + g.round.deposits * 1000 : s));
  const standings = order.map((seat, i): Standing => ({
    seat,
    rank: (i + 1) as Standing['rank'],
    score: scores[seat],
    points: (scores[seat] - RETURN_SCORE) / 1000 + UMA[i] + (i === 0 ? OKA : 0),
  }));
  return { ...g, round: { ...g.round, scores, deposits: 0 }, status: 'finished', standings };
}
