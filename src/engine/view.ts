/**
 * 全情報から，1人のプレイヤーに見える情報だけを写し取る．
 * PlayerView を作れるのはこの関数だけで，ここが情報の唯一の出口になる．
 */
import { isFuriten } from './legal.ts';
import type { PlayerView, PublicPlayer, Seat, ViewData, ViewPhase } from './public.ts';
import { seatWind, SEATS, wallRemaining, type GameState, type RoundState } from './state.ts';

export function viewFor(g: GameState, seat: Seat): PlayerView {
  const r = g.round;
  const view: ViewData = {
    seat,
    own: {
      hand: [...r.players[seat].hand],
      drawn: r.phase.type === 'turn' && r.phase.seat === seat ? r.phase.drawn : null,
      furiten: isFuriten(r, seat),
    },
    players: SEATS.map((s) => publicPlayer(r, s)),
    gameLength: g.length,
    kyoku: g.kyoku,
    roundWind: r.roundWind,
    dealer: r.dealer,
    initialDealer: g.initialDealer,
    honba: r.honba,
    deposits: r.deposits,
    doraIndicators: r.wall.doraIndicators.slice(0, r.doraCount),
    wallRemaining: wallRemaining(r),
    phase: viewPhase(r),
    standings: g.standings,
  };
  return view as PlayerView;
}

/** 項目を1つずつ書き写す．展開構文(...p)を使うと，非公開の項目が混ざるおそれがある */
function publicPlayer(r: RoundState, seat: Seat): PublicPlayer {
  const p = r.players[seat];
  return {
    seat,
    wind: seatWind(r, seat),
    score: r.scores[seat],
    handCount: p.hand.length,
    melds: p.melds.map((m) => ({ type: m.type, tiles: [...m.tiles], from: m.from, calledTile: m.calledTile })),
    river: p.river.map((d) => ({ tile: d.tile, tsumogiri: d.tsumogiri, riichi: d.riichi, calledBy: d.calledBy, order: d.order })),
    riichi: p.riichi,
    ippatsu: p.ippatsu,
  };
}

function viewPhase(r: RoundState): ViewPhase {
  const { phase } = r;
  switch (phase.type) {
    case 'turn':
      return { type: 'turn', seat: phase.seat, rinshan: phase.rinshan };
    case 'afterCall':
      return { type: 'afterCall', seat: phase.seat };
    case 'reaction':
      // だれが鳴けるか，だれが返答済みかは，手牌の手がかりになるので渡さない
      return { type: 'reaction', cause: phase.cause, tile: phase.tile, from: phase.from };
    case 'ended':
      return { type: 'ended', result: phase.result };
  }
}
