import { describe, expect, it } from 'vitest';
import type { RoundResult, Seat } from '../../src/engine/public.ts';
import { advance, applyAction, createGame, pendingDecisions } from '../../src/engine/game.ts';
import type { GameState } from '../../src/engine/state.ts';
import { gameWith, Table } from './table.ts';

const PINFU_A = '123567m345p67s99s';

/** 結果と点数だけを指定して，局が終わった直後の対局を作る */
function ended(result: RoundResult, over: Partial<GameState> = {}, setup: { dealer?: Seat; scores?: number[]; honba?: number; deposits?: number } = {}) {
  const t = new Table({}, setup);
  return gameWith({ ...t.r, phase: { type: 'ended', result } }, { status: 'roundOver', ...over });
}
const none = [0, 0, 0, 0] as const;
const winBy = (...seats: Seat[]): RoundResult =>
  ({ type: 'win', loser: null, wins: seats.map((seat) => ({ seat })), deltas: none }) as unknown as RoundResult;
const exhaustive = (tenpai: Seat[]): RoundResult => ({
  type: 'exhaustive', nagashi: [], deltas: none, tenpaiHands: [0, 1, 2, 3].map((s) => (tenpai.includes(s as Seat) ? [] : null)),
});

describe('連荘と本場', () => {
  it.each([
    ['子の和了: 親が流れ，本場は0', winBy(1), 1, 0],
    ['親の和了: 連荘，本場+1', winBy(0), 0, 3],
    ['親を含むダブロン: 連荘', winBy(1, 0), 0, 3],
    ['流局で親がテンパイ: 連荘', exhaustive([0]), 0, 3],
    ['流局で親がノーテン: 親が流れても本場+1', exhaustive([1, 2]), 1, 3],
    ['途中流局: 連荘', { type: 'abort', reason: '三家和', deltas: none } as RoundResult, 0, 3],
  ])('%s', (_, result, dealer, honba) => {
    const g = advance(ended(result, {}, { honba: 2, deposits: 1, scores: [24000, 25000, 25000, 25000] }));
    expect(g.round.dealer).toBe(dealer);
    expect(g.kyoku).toBe(dealer);
    expect(g.round.honba).toBe(honba);
    expect(g.round.deposits).toBe(1);
    expect(g.round.scores).toEqual([24000, 25000, 25000, 25000]);
  });
  it('半荘戦は東4局の次に南1局．起家に親が戻る', () => {
    const g = advance(ended(winBy(0), { length: 'hanchan', kyoku: 3 }, { dealer: 3 }));
    expect(g).toMatchObject({ kyoku: 4, status: 'playing' });
    expect(g.round).toMatchObject({ dealer: 0, roundWind: 1 });
  });
});

describe('終局', () => {
  const last = { kyoku: 3 } as const;
  it('東風戦は東4局で親が流れたら終わる．全員30000点未満でも延長しない', () => {
    expect(advance(ended(winBy(0), last, { dealer: 3 })).status).toBe('finished');
  });
  it('東4局でも親が連荘すれば続く', () => {
    expect(advance(ended(exhaustive([3]), last, { dealer: 3 }))).toMatchObject({ status: 'playing', kyoku: 3 });
  });
  it('0点未満で飛び．0点ちょうどは続行', () => {
    const at = (scores: number[]) => advance(ended(winBy(1), {}, { scores })).status;
    expect(at([-100, 50100, 25000, 25000])).toBe('finished');
    expect(at([0, 50000, 25000, 25000])).toBe('playing');
  });
  it('ウマとオカ，残った供託', () => {
    const g = advance(ended(winBy(0), last, { dealer: 3, scores: [35000, 28000, 20000, 15000], deposits: 2 }));
    // 1位: 35000+供託2000=37000 → 7+ウマ20+オカ20=47．2位: -2+10=8．3位: -10-10=-20．4位: -15-20=-35
    expect(g.standings!.map((s) => [s.seat, s.score, s.points])).toEqual([
      [0, 37000, 47], [1, 28000, 8], [2, 20000, -20], [3, 15000, -35],
    ]);
  });
  it('同点は起家に近い人が上位', () => {
    const g = advance(ended(winBy(0), { ...last, initialDealer: 2 }, { dealer: 1 }));
    expect(g.standings!.map((s) => s.seat)).toEqual([2, 3, 0, 1]);
  });
});

describe('あがり止め', () => {
  /** 最終局の親(席0とする)がツモ和了した対局 */
  const dealerWins = (scores: number[], kyoku = 3) => {
    const t = new Table({ hands: [PINFU_A], draws: '8s', dora: '3z' }, { scores }).patch({ interrupted: true });
    return applyAction(gameWith(t.r, { kyoku, initialDealer: 1 }), 0, { type: 'tsumo' });
  };
  it('1位になった親は，終了か続行を選べる', () => {
    const g = dealerWins([25000, 25000, 25000, 25000]);
    expect(g.status).toBe('agariyame');
    expect(pendingDecisions(g)).toEqual([{ seat: 0, actions: [{ type: 'finishGame' }, { type: 'continueGame' }] }]);
    expect(applyAction(g, 0, { type: 'finishGame' }).status).toBe('finished');
    const next = advance(applyAction(g, 0, { type: 'continueGame' }));
    expect(next).toMatchObject({ status: 'playing', kyoku: 3 });
    expect(next.round.honba).toBe(1);
  });
  it('1位でなければ選べず，連荘する', () => {
    const g = dealerWins([10000, 40000, 25000, 25000]);
    expect(g.status).toBe('roundOver');
    expect(advance(g).status).toBe('playing');
  });
  it('最終局より前では選べない', () => expect(dealerWins([25000, 25000, 25000, 25000], 2).status).toBe('roundOver'));
  it('テンパイ流局では選べない', () => {
    const g = ended(exhaustive([0]), { kyoku: 3 });
    expect(pendingDecisions(g)).toEqual([]);
  });
});

it('同じ seed なら同じ配牌になり，局ごとには変わる', () => {
  const a = createGame({ length: 'tonpu', seed: [1, 2, 3, 4] });
  expect(createGame({ length: 'tonpu', seed: [1, 2, 3, 4] })).toEqual(a);
  const next = advance({ ...a, status: 'roundOver', round: { ...a.round, phase: { type: 'ended', result: exhaustive([]) } } });
  expect(next.round.wall).not.toEqual(a.round.wall);
});
