/** 合法手の列挙．画面も CPU も，ここで求めた一覧から選ぶだけにする． */
import { decompose, isClosed, isDiscardFuriten, waitsOf } from '../core/agari.ts';
import { evaluateWin, type WinResult } from '../core/score.ts';
import { shanten } from '../core/shanten.ts';
import { countKinds, isRed, isYaochu, kindOf, suitOf, type Kind, type TileId } from '../core/tiles.ts';
import type { WinContext } from '../core/yaku.ts';
import type { Action, Seat } from './public.ts';
import {
  distance, isFirstTurn, MAX_KANS, seatWind, SEATS, wallRemaining,
  type ReactionPhase, type RoundPhase, type RoundState,
} from './state.ts';

type TurnPhase = Extract<RoundPhase, { type: 'turn' }>;

// ───────── 和了 ─────────

/** 和了の評価に必要な状況を，局の状態から集める */
export function winContext(
  r: RoundState,
  seat: Seat,
  winTile: TileId,
  how: { winBy: 'tsumo'; rinshan: boolean } | { winBy: 'ron'; chankan: boolean },
): WinContext {
  const p = r.players[seat];
  const tsumo = how.winBy === 'tsumo';
  return {
    concealed: tsumo ? p.hand : [...p.hand, winTile],
    melds: p.melds,
    winTile,
    winBy: how.winBy,
    seatWind: seatWind(r, seat),
    roundWind: r.roundWind,
    riichi: p.riichi,
    ippatsu: p.ippatsu,
    rinshan: how.winBy === 'tsumo' && how.rinshan,
    chankan: how.winBy === 'ron' && how.chankan,
    lastTile: wallRemaining(r) === 0,
    firstDraw: tsumo && isFirstTurn(r, seat),
    doraIndicators: r.wall.doraIndicators.slice(0, r.doraCount),
    uraIndicators: r.wall.uraIndicators.slice(0, r.doraCount),
  };
}

export const evaluateTsumo = (r: RoundState, phase: TurnPhase): WinResult | null =>
  evaluateWin(winContext(r, phase.seat, phase.drawn, { winBy: 'tsumo', rinshan: phase.rinshan }));

export const evaluateRon = (r: RoundState, seat: Seat, tile: TileId, chankan: boolean): WinResult | null =>
  evaluateWin(winContext(r, seat, tile, { winBy: 'ron', chankan }));

/** 引いた牌を除いた手の待ち */
export function currentWaits(r: RoundState, seat: Seat): Kind[] {
  const { hand, melds } = r.players[seat];
  const drawn = r.phase.type === 'turn' && r.phase.seat === seat ? r.phase.drawn : null;
  return waitsOf(hand.filter((t) => t !== drawn), melds);
}

export function isFuriten(r: RoundState, seat: Seat, waits: readonly Kind[] = currentWaits(r, seat)): boolean {
  const p = r.players[seat];
  return p.missedThisTurn || p.missedAfterRiichi || isDiscardFuriten(waits, p.river.map((d) => d.tile));
}

// ───────── 自分の手番 ─────────

export function turnActions(r: RoundState, phase: TurnPhase): Action[] {
  const { seat, drawn } = phase;
  const p = r.players[seat];
  const actions: Action[] = [];

  if (evaluateTsumo(r, phase)) actions.push({ type: 'tsumo' });

  const discardable = p.riichi === 'none' ? p.hand : [drawn];
  for (const tile of discardable) actions.push({ type: 'discard', tile });
  for (const tile of riichiTiles(r, seat)) actions.push({ type: 'riichi', tile });

  if (canKan(r)) {
    countKinds(p.hand).forEach((n, kind) => {
      if (n === 4 && (p.riichi === 'none' || keepsWaitAfterKan(p.hand, p.melds, drawn, kind))) {
        actions.push({ type: 'ankan', kind });
      }
    });
    for (const m of p.melds) {
      const tile = m.type === 'pon' ? p.hand.find((t) => kindOf(t) === kindOf(m.tiles[0])) : undefined;
      if (tile !== undefined) actions.push({ type: 'kakan', tile });
    }
  }

  if (isFirstTurn(r, seat) && new Set(p.hand.map(kindOf).filter(isYaochu)).size >= 9) {
    actions.push({ type: 'nineTerminals' });
  }
  return actions;
}

/** 嶺上牌が残っていて，山の最後の牌でもないこと */
const canKan = (r: RoundState): boolean => r.kanCount < MAX_KANS && wallRemaining(r) > 0;

/** 捨てるとテンパイになり，リーチを宣言できる牌 */
function riichiTiles(r: RoundState, seat: Seat): TileId[] {
  const { hand, melds, riichi } = r.players[seat];
  if (riichi !== 'none' || !isClosed(melds) || r.scores[seat] < 1000 || wallRemaining(r) < 4) return [];
  if (shanten(countKinds(hand), melds.length) > 0) return [];
  return hand.filter((tile) => waitsOf(hand.filter((t) => t !== tile), melds).length > 0);
}

/**
 * リーチ後の暗槓の条件．
 * 引いた牌で槓をし，待ちが変わらず，どの和了形でもその3枚が刻子になっていること．
 */
export function keepsWaitAfterKan(
  hand: readonly TileId[], melds: RoundState['players'][number]['melds'], drawn: TileId, kind: Kind,
): boolean {
  if (kindOf(drawn) !== kind) return false;
  const before = hand.filter((t) => t !== drawn);
  const waits = waitsOf(before, melds);
  const after = waitsOf(
    hand.filter((t) => kindOf(t) !== kind),
    [...melds, { type: 'ankan', tiles: hand.filter((t) => kindOf(t) === kind), from: null, calledTile: null }],
  );
  if (waits.join() !== after.join()) return false;
  return waits.every((w) => {
    const counts = countKinds(before);
    counts[w]++;
    return decompose(counts, melds.length).every(
      (d) => d.shape === 'standard' && d.mentsu.some((m) => m.type === 'triplet' && m.kind === kind),
    );
  });
}

// ───────── 鳴いた後の打牌 ─────────

export const afterCallActions = (r: RoundState, seat: Seat, forbidden: readonly Kind[]): Action[] =>
  r.players[seat].hand.filter((t) => !forbidden.includes(kindOf(t))).map((tile) => ({ type: 'discard', tile }));

/**
 * 食い替えになる牌の種類．
 * 鳴いた牌と同じ牌に加え，両面で鳴いた順子の反対側も禁止する(23で1を鳴いて4を捨てるなど)．
 */
export function forbiddenAfterCall(called: Kind, own: readonly Kind[]): Kind[] {
  const low = Math.min(called, ...own);
  if (low === Math.max(called, ...own)) return [called]; // ポン
  const other = called === low ? called + 3 : called === low + 2 ? called - 3 : null;
  return other !== null && other >= 0 && suitOf(other) === suitOf(called) ? [called, other] : [called];
}

// ───────── 他家の牌への反応 ─────────

export type ReactionCause = Pick<ReactionPhase, 'cause' | 'tile' | 'from' | 'abort'>;

/** 各席の選択肢と，その牌で和了形になるかどうか */
export function reactionOptions(r: RoundState, cause: ReactionCause): Pick<ReactionPhase, 'options' | 'completes'> {
  const options: Action[][] = [];
  const completes: boolean[] = [];
  for (const seat of SEATS) {
    const actions: Action[] = [];
    let complete = false;
    if (seat !== cause.from) {
      const waits = currentWaits(r, seat);
      complete = waits.includes(kindOf(cause.tile));
      if (complete && !isFuriten(r, seat, waits) && evaluateRon(r, seat, cause.tile, cause.cause === 'kakan')) {
        actions.push({ type: 'ron' });
      }
      // 途中流局になる捨て牌は，ロン以外では使えない
      if (cause.cause === 'discard' && cause.abort === null) actions.push(...callActions(r, seat, cause));
      if (actions.length > 0) actions.push({ type: 'pass' });
    }
    options.push(actions);
    completes.push(complete);
  }
  return { options, completes };
}

function callActions(r: RoundState, seat: Seat, { tile, from }: ReactionCause): Action[] {
  const { hand, riichi } = r.players[seat];
  if (riichi !== 'none' || wallRemaining(r) === 0) return [];
  const called = kindOf(tile);
  const actions: Action[] = [];
  const canDiscardAfter = (used: readonly TileId[]) => {
    const forbidden = forbiddenAfterCall(called, used.map(kindOf));
    return hand.some((t) => !used.includes(t) && !forbidden.includes(kindOf(t)));
  };

  const same = hand.filter((t) => kindOf(t) === called);
  for (const tiles of distinctPairs(same, same)) if (canDiscardAfter(tiles)) actions.push({ type: 'pon', tiles });
  if (same.length === 3 && canKan(r)) actions.push({ type: 'daiminkan' });

  if (distance(from, seat) === 1 && suitOf(called) < 3) {
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
      if (Math.floor((called + a) / 9) !== suitOf(called) || Math.floor((called + b) / 9) !== suitOf(called)) continue;
      const pairs = distinctPairs(
        hand.filter((t) => kindOf(t) === called + a),
        hand.filter((t) => kindOf(t) === called + b),
      );
      for (const tiles of pairs) if (canDiscardAfter(tiles)) actions.push({ type: 'chi', tiles });
    }
  }
  return actions;
}

/** 2枚の選び方．赤の有無が同じものは1通りにまとめる */
function distinctPairs(as: readonly TileId[], bs: readonly TileId[]): [TileId, TileId][] {
  const found = new Map<string, [TileId, TileId]>();
  for (const a of as)
    for (const b of bs) {
      if (a === b) continue;
      const pair: [TileId, TileId] = a < b ? [a, b] : [b, a];
      const key = pair.map(isRed).join();
      if (!found.has(key)) found.set(key, pair);
    }
  return [...found.values()];
}
