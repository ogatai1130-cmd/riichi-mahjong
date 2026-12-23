/**
 * 1局の進行．
 *
 * 公開する関数は，受け取った状態を変えずに新しい状態を返す．
 * 内部では最初に複製を作り，その複製だけを書き換える．
 */
import { winPayment, type Deltas } from '../core/payment.ts';
import { CHUN, EAST, HAKU, isYaochu, kindOf, type Kind, type TileId, type Wind } from '../core/tiles.ts';
import { dealFrom, type Wall } from '../core/wall.ts';
import {
  afterCallActions, currentWaits, evaluateRon, evaluateTsumo, forbiddenAfterCall, reactionOptions, turnActions,
} from './legal.ts';
import type { AbortReason, Action, Decision, RoundResult, Seat, TableMeld, WinRecord } from './public.ts';
import {
  DEALT, distance, isFirstTurn, MAX_KANS, seatAfter, SEATS, wallRemaining,
  type ReactionPhase, type RoundState,
} from './state.ts';

export interface RoundSetup {
  readonly wall: Wall;
  readonly dealer: Seat;
  readonly roundWind: Wind;
  readonly honba: number;
  readonly deposits: number;
  readonly scores: readonly number[];
}

export function startRound(s: RoundSetup): RoundState {
  const { hands } = dealFrom(s.wall);
  const r: RoundState = {
    ...s,
    scores: [...s.scores],
    players: SEATS.map((seat) => ({
      hand: [...hands[distance(s.dealer, seat)]],
      melds: [],
      river: [],
      riichi: 'none',
      ippatsu: false,
      missedThisTurn: false,
      missedAfterRiichi: false,
      liability: null,
    })),
    phase: { type: 'afterCall', seat: s.dealer, forbidden: [] }, // 直後の draw で置き換わる
    drawCount: 0,
    kanCount: 0,
    doraCount: 1,
    pendingDora: 0,
    interrupted: false,
  };
  draw(r, s.dealer);
  return r;
}

// ───────── 外から使う関数 ─────────

const decisionCache = new WeakMap<RoundState, readonly Decision[]>();

/** 今，選択を求められている席と合法手 */
export function roundDecisions(r: RoundState): readonly Decision[] {
  const cached = decisionCache.get(r);
  if (cached) return cached;
  const decisions = findDecisions(r);
  decisionCache.set(r, decisions);
  return decisions;
}

function findDecisions(r: RoundState): Decision[] {
  const { phase } = r;
  switch (phase.type) {
    case 'turn':
      return [{ seat: phase.seat, actions: turnActions(r, phase) }];
    case 'afterCall':
      return [{ seat: phase.seat, actions: afterCallActions(r, phase.seat, phase.forbidden) }];
    case 'reaction':
      return SEATS.filter((s) => needsResponse(phase, s)).map((seat) => ({ seat, actions: phase.options[seat] }));
    case 'ended':
      return [];
  }
}

const needsResponse = (p: ReactionPhase, seat: Seat) => p.options[seat].length > 0 && p.responses[seat] === null;

/** 合法手かどうかを検査してから反映する */
export function applyToRound(before: RoundState, seat: Seat, action: Action): RoundState {
  const decision = roundDecisions(before).find((d) => d.seat === seat);
  if (!decision?.actions.some((a) => sameAction(a, action))) {
    throw new Error(`席${seat}は今この行動を選べません: ${JSON.stringify(action)}`);
  }
  const r = copyRound(before);
  if (r.phase.type === 'reaction') {
    r.phase = { ...r.phase, responses: r.phase.responses.map((x, s) => (s === seat ? action : x)) };
    settleReaction(r);
  } else {
    playTurn(r, seat, action);
  }
  return r;
}

export function sameAction(a: Action, b: Action): boolean {
  if (a.type !== b.type) return false;
  if ('tile' in a) return a.tile === (b as typeof a).tile;
  if ('kind' in a) return a.kind === (b as typeof a).kind;
  if ('tiles' in a) return [...a.tiles].sort().join() === [...(b as typeof a).tiles].sort().join();
  return true;
}

// ───────── 以下は複製した状態 r を書き換える ─────────

const copyRound = (r: RoundState): RoundState => ({
  ...r,
  scores: [...r.scores],
  players: r.players.map((p) => ({ ...p, hand: [...p.hand], melds: [...p.melds], river: [...p.river] })),
});

function draw(r: RoundState, seat: Seat): void {
  const drawn = r.wall.live[DEALT + r.drawCount++];
  r.players[seat].hand.push(drawn);
  r.phase = { type: 'turn', seat, drawn, rinshan: false };
}

function drawRinshan(r: RoundState, seat: Seat): void {
  const drawn = r.wall.rinshan[r.kanCount++];
  r.players[seat].hand.push(drawn);
  r.phase = { type: 'turn', seat, drawn, rinshan: true };
}

/** 明槓の槓ドラを，次の打牌か次の槓の直前にめくる */
function revealPendingDora(r: RoundState): void {
  r.doraCount += r.pendingDora;
  r.pendingDora = 0;
}

function takeFromHand(r: RoundState, seat: Seat, tiles: readonly TileId[]): void {
  const p = r.players[seat];
  p.hand = p.hand.filter((t) => !tiles.includes(t));
}

/** 鳴きや槓が入ると，一発と「1巡目」の役は消える */
function interrupt(r: RoundState): void {
  r.interrupted = true;
  for (const p of r.players) p.ippatsu = false;
}

function playTurn(r: RoundState, seat: Seat, action: Action): void {
  const p = r.players[seat];
  switch (action.type) {
    case 'discard':
      return discard(r, seat, action.tile, false);
    case 'riichi':
      p.riichi = isFirstTurn(r, seat) ? 'double' : 'riichi';
      return discard(r, seat, action.tile, true);
    case 'tsumo':
      return endByTsumo(r, seat);
    case 'nineTerminals':
      return endByAbort(r, '九種九牌');
    case 'ankan': {
      revealPendingDora(r);
      const tiles = p.hand.filter((t) => kindOf(t) === action.kind);
      takeFromHand(r, seat, tiles);
      p.melds.push({ type: 'ankan', tiles, from: null, calledTile: null });
      interrupt(r);
      r.doraCount++; // 暗槓の槓ドラはすぐめくる
      return drawRinshan(r, seat);
    }
    case 'kakan': {
      revealPendingDora(r);
      takeFromHand(r, seat, [action.tile]);
      p.melds = p.melds.map((m) =>
        m.type === 'pon' && kindOf(m.tiles[0]) === kindOf(action.tile)
          ? { ...m, type: 'kakan', tiles: [...m.tiles, action.tile] }
          : m,
      );
      return openReaction(r, { cause: 'kakan', tile: action.tile, from: seat, abort: null, declaresRiichi: false });
    }
    default:
      throw new Error(`手番では選べない行動です: ${action.type}`);
  }
}

function discard(r: RoundState, seat: Seat, tile: TileId, riichi: boolean): void {
  revealPendingDora(r);
  const p = r.players[seat];
  const tsumogiri = r.phase.type === 'turn' && r.phase.drawn === tile;
  takeFromHand(r, seat, [tile]);
  const order = r.players.reduce((n, x) => n + x.river.length, 0);
  p.river.push({ tile, tsumogiri, riichi, calledBy: null, order });
  p.missedThisTurn = false;
  p.ippatsu = false;
  openReaction(r, { cause: 'discard', tile, from: seat, abort: abortAfterDiscard(r), declaresRiichi: riichi });
}

/** この捨て牌がロンされなければ成立する途中流局 */
function abortAfterDiscard(r: RoundState): AbortReason | null {
  const first = r.players.map((p) => (p.river.length === 1 ? kindOf(p.river[0].tile) : -1));
  if (!r.interrupted && first[0] >= EAST && first[0] < HAKU && first.every((k) => k === first[0])) return '四風連打';
  if (r.players.every((p) => p.riichi !== 'none')) return '四家立直';
  const kans = r.players.map((p) => p.melds.filter((m) => m.type !== 'chi' && m.type !== 'pon').length);
  // 1人で4回槓をしたときは四槓子の可能性があるので続行する
  if (r.kanCount === MAX_KANS && !kans.includes(MAX_KANS)) return '四槓散了';
  return null;
}

function openReaction(
  r: RoundState,
  cause: Pick<ReactionPhase, 'cause' | 'tile' | 'from' | 'abort' | 'declaresRiichi'>,
): void {
  r.phase = { type: 'reaction', ...cause, ...reactionOptions(r, cause), responses: [null, null, null, null] };
  settleReaction(r);
}

/** 全員の返答がそろっていれば，優先順位(ロン，ポン・槓，チー)に従って1つに決める */
function settleReaction(r: RoundState): void {
  const phase = r.phase as ReactionPhase;
  if (SEATS.some((s) => needsResponse(phase, s))) return;
  const { from, tile, responses } = phase;
  // 放銃者の下家から順に並べる
  const others = [1, 2, 3].map((n) => seatAfter(from, n));

  const winners = others.filter((s) => responses[s]?.type === 'ron');
  if (winners.length === 3) return endByAbort(r, '三家和');
  if (winners.length > 0) return endByRon(r, winners, phase);

  // ここから先はロンされなかった場合
  for (const s of others) {
    if (!phase.completes[s]) continue;
    if (r.players[s].riichi === 'none') r.players[s].missedThisTurn = true;
    else r.players[s].missedAfterRiichi = true;
  }
  if (phase.declaresRiichi) {
    r.scores[from] -= 1000;
    r.deposits++;
    r.players[from].ippatsu = true;
  }
  if (phase.abort) return endByAbort(r, phase.abort);

  if (phase.cause === 'kakan') {
    interrupt(r);
    r.pendingDora++;
    return drawRinshan(r, from);
  }

  const byType = (...types: Action['type'][]) => others.find((s) => types.includes(responses[s]?.type ?? 'pass'));
  const caller = byType('pon', 'daiminkan') ?? byType('chi');
  if (caller !== undefined) return call(r, caller, responses[caller]!, tile, from);

  if (wallRemaining(r) === 0) return endByExhaustion(r);
  draw(r, seatAfter(from));
}

function call(r: RoundState, seat: Seat, action: Action, tile: TileId, from: Seat): void {
  const p = r.players[seat];
  const own =
    action.type === 'pon' || action.type === 'chi' ? action.tiles : p.hand.filter((t) => kindOf(t) === kindOf(tile));
  const type = action.type as 'pon' | 'chi' | 'daiminkan';
  takeFromHand(r, seat, own);
  const river = r.players[from].river;
  river[river.length - 1] = { ...river[river.length - 1], calledBy: seat };
  p.melds.push({ type, tiles: [...own, tile], from, calledTile: tile });
  if (type !== 'chi') p.liability ??= liabilityFor(p.melds, kindOf(tile), from);
  interrupt(r);
  if (type === 'daiminkan') {
    r.pendingDora++;
    drawRinshan(r, seat);
  } else {
    r.phase = { type: 'afterCall', seat, forbidden: forbiddenAfterCall(kindOf(tile), own.map(kindOf)) };
  }
}

/** 大三元の3つ目，大四喜の4つ目を鳴かせた人が責任を負う */
function liabilityFor(melds: readonly TableMeld[], called: Kind, from: Seat): RoundState['players'][number]['liability'] {
  const count = (low: Kind, high: Kind) =>
    melds.filter((m) => m.type !== 'chi' && kindOf(m.tiles[0]) >= low && kindOf(m.tiles[0]) <= high).length;
  if (called >= HAKU && count(HAKU, CHUN) === 3) return { seat: from, yakuman: '大三元' };
  if (called >= EAST && called < HAKU && count(EAST, EAST + 3) === 4) return { seat: from, yakuman: '大四喜' };
  return null;
}

// ───────── 局の終了 ─────────

function finish(r: RoundState, result: RoundResult): void {
  r.scores = r.scores.map((s, i) => s + result.deltas[i]);
  r.phase = { type: 'ended', result };
}

const addDeltas = (list: readonly Deltas[]): Deltas =>
  list.reduce<Deltas>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]], [0, 0, 0, 0]);

function winRecord(
  r: RoundState, seat: Seat, loser: Seat | null, winTile: TileId, result: WinRecord['result'], takesTable: boolean,
): WinRecord {
  const p = r.players[seat];
  const liable = p.liability && result.yakuman.includes(p.liability.yakuman) ? p.liability.seat : null;
  return {
    seat,
    concealed: loser === null ? [...p.hand] : [...p.hand, winTile],
    winTile,
    result,
    liable,
    uraIndicators: p.riichi === 'none' ? [] : r.wall.uraIndicators.slice(0, r.doraCount),
    deltas: winPayment({
      base: result.base,
      winner: seat,
      dealer: r.dealer,
      loser,
      honba: takesTable ? r.honba : 0,
      deposits: takesTable ? r.deposits : 0,
      ...(liable !== null && { liability: { seat: liable, units: 1 } }),
    }),
  };
}

function endByTsumo(r: RoundState, seat: Seat): void {
  if (r.phase.type !== 'turn') throw new Error('ツモ番ではありません');
  const win = winRecord(r, seat, null, r.phase.drawn, evaluateTsumo(r, r.phase)!, true);
  r.deposits = 0;
  finish(r, { type: 'win', loser: null, wins: [win], deltas: win.deltas });
}

/** winners は放銃者の下家から順．先頭の1人が本場と供託を受け取る */
function endByRon(r: RoundState, winners: readonly Seat[], phase: ReactionPhase): void {
  const wins = winners.map((seat, i) => {
    const result = evaluateRon(r, seat, phase.tile, phase.cause === 'kakan')!;
    return winRecord(r, seat, phase.from, phase.tile, result, i === 0);
  });
  r.deposits = 0;
  finish(r, { type: 'win', loser: phase.from, wins, deltas: addDeltas(wins.map((w) => w.deltas)) });
}

const endByAbort = (r: RoundState, reason: AbortReason): void =>
  finish(r, { type: 'abort', reason, deltas: [0, 0, 0, 0] });

/** 荒牌流局．流し満貫があれば，ノーテン罰符の代わりにその支払いをする */
function endByExhaustion(r: RoundState): void {
  const tenpaiHands = SEATS.map((s) => (currentWaits(r, s).length > 0 ? [...r.players[s].hand] : null));
  const nagashi = SEATS.filter((s) => r.players[s].river.every((d) => isYaochu(kindOf(d.tile)) && d.calledBy === null));
  const deltas =
    nagashi.length > 0
      ? addDeltas(
          nagashi.map((winner) =>
            winPayment({ base: 2000, winner, dealer: r.dealer, loser: null, honba: 0, deposits: 0 }),
          ),
        )
      : notenPayment(tenpaiHands.map((h) => h !== null));
  finish(r, { type: 'exhaustive', tenpaiHands, nagashi, deltas });
}

/** ノーテンの人が合計3000点を出し，テンパイの人で分ける */
export function notenPayment(tenpai: readonly boolean[]): Deltas {
  const n = tenpai.filter(Boolean).length;
  if (n === 0 || n === 4) return [0, 0, 0, 0];
  return tenpai.map((t) => (t ? 3000 / n : -3000 / (4 - n))) as unknown as Deltas;
}
