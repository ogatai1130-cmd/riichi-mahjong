/** 山を指定して，台本どおりに局を進めるためのテスト用の道具． */
import { formatKind, parseTiles } from '../../src/core/notation.ts';
import { createRandom, seedFrom, shuffled } from '../../src/core/random.ts';
import { kindOf, type TileId } from '../../src/core/tiles.ts';
import { wallFromTiles, type Wall } from '../../src/core/wall.ts';
import type { Action, Discard, RoundResult, Seat } from '../../src/engine/public.ts';
import { applyToRound, roundDecisions, startRound, type RoundSetup } from '../../src/engine/round.ts';
import type { GameState, PlayerState, RoundState } from '../../src/engine/state.ts';

export interface Rig {
  /** 席0(親)から順の配牌．足りない分は残りの牌で埋める */
  hands?: readonly string[];
  /** ツモる順の牌．空白で区切ってよい */
  draws?: string;
  rinshan?: string;
  /** ドラ表示牌と裏ドラ表示牌 */
  dora?: string;
  ura?: string;
}

export function rigWall(rig: Rig): Wall {
  const used = new Set<TileId>();
  const fixed = {
    hands: [0, 1, 2, 3].map((i) => parseTiles(rig.hands?.[i] ?? '', used)),
    draws: parseTiles(rig.draws ?? '', used),
    rinshan: parseTiles(rig.rinshan ?? '', used),
    dora: parseTiles(rig.dora ?? '', used),
    ura: parseTiles(rig.ura ?? '', used),
  };
  const rest = shuffled(
    Array.from({ length: 136 }, (_, i) => i).filter((t) => !used.has(t)),
    createRandom(seedFrom('filler')),
  );
  const fill = (tiles: TileId[], size: number) => {
    if (tiles.length > size) throw new Error(`牌が多すぎます: ${tiles.length} > ${size}`);
    return [...tiles, ...rest.splice(0, size - tiles.length)];
  };
  return wallFromTiles([
    ...fixed.hands.flatMap((h) => fill(h, 13)),
    ...fill(fixed.draws, 70),
    ...fill(fixed.rinshan, 4),
    ...fill(fixed.dora, 5),
    ...fill(fixed.ura, 5),
  ]);
}

type Reply = 'ron' | 'pon' | 'chi' | 'daiminkan';

/** 席0を親とする卓 */
export class Table {
  r: RoundState;
  constructor(rig: Rig, setup: Partial<RoundSetup> = {}) {
    this.r = startRound({
      wall: rigWall(rig), dealer: 0, roundWind: 0, honba: 0, deposits: 0, scores: [25000, 25000, 25000, 25000], ...setup,
    });
  }

  actions(seat: Seat): readonly Action[] {
    return roundDecisions(this.r).find((d) => d.seat === seat)?.actions ?? [];
  }
  types(seat: Seat): string[] {
    return [...new Set(this.actions(seat).map((a) => a.type))];
  }
  act(seat: Seat, action: Action): this {
    this.r = applyToRound(this.r, seat, action);
    return this;
  }
  /** 種類だけを指定して，合法手の最初の1つを選ぶ */
  do(seat: Seat, type: Action['type']): this {
    const action = this.actions(seat).find((a) => a.type === type);
    if (!action) throw new Error(`席${seat}は ${type} を選べません: ${this.types(seat).join()}`);
    return this.act(seat, action);
  }
  /** 牌を捨てるが，他家の返答はまだ待つ */
  put(seat: Seat, tile: string, type: 'discard' | 'riichi' = 'discard'): this {
    const action = this.actions(seat).find((a) => a.type === type && formatKind(kindOf(a.tile)) === tile);
    if (!action) throw new Error(`席${seat}は ${tile} で ${type} を選べません`);
    return this.act(seat, action);
  }
  /** 指定した席だけが反応し，ほかは見送る */
  reply(replies: Partial<Record<Seat, Reply>> = {}): this {
    for (const { seat } of this.r.phase.type === 'reaction' ? roundDecisions(this.r) : []) {
      this.do(seat, replies[seat] ?? 'pass');
    }
    return this;
  }
  discard(seat: Seat, tile: string, replies: Partial<Record<Seat, Reply>> = {}): this {
    return this.put(seat, tile).reply(replies);
  }
  riichi(seat: Seat, tile: string, replies: Partial<Record<Seat, Reply>> = {}): this {
    return this.put(seat, tile, 'riichi').reply(replies);
  }

  get result(): RoundResult {
    if (this.r.phase.type !== 'ended') throw new Error('局が終わっていません');
    return this.r.phase.result;
  }
  get win() {
    if (this.result.type !== 'win') throw new Error('和了ではありません');
    return this.result;
  }
  yaku(index = 0): string[] {
    const { yaku, yakuman } = this.win.wins[index].result;
    return [...yaku.map((y) => y.name), ...yakuman];
  }
  /** 途中の局面を直接作る．台本で最後まで打つと長くなる場合に使う */
  patch(change: Partial<RoundState>, players: Partial<Record<Seat, Partial<PlayerState>>> = {}): this {
    this.r = { ...this.r, ...change, players: this.r.players.map((p, i) => ({ ...p, ...players[i as Seat] })) };
    return this;
  }
}

export const river = (text: string, calledBy: Seat | null = null): Discard[] =>
  parseTiles(text).map((tile, order) => ({ tile, tsumogiri: false, riichi: false, calledBy, order }));

export const gameWith = (round: RoundState, over: Partial<GameState> = {}): GameState => ({
  length: 'tonpu', seed: [1, 2, 3, 4], initialDealer: 0, kyoku: 0, roundIndex: 0, round, status: 'playing', standings: null,
  ...over,
});
