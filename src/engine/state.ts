/** ゲームの全情報．山や全員の手牌を含むので，CPU には渡さない． */
import type { Wall } from '../core/wall.ts';
import type { Seed } from '../core/random.ts';
import type { Kind, TileId, Wind } from '../core/tiles.ts';
import type { AbortReason, Action, Discard, RiichiState, RoundResult, Seat, Standing, TableMeld } from './public.ts';

export const SEATS: readonly Seat[] = [0, 1, 2, 3];
export const INITIAL_SCORE = 25_000;
export const MAX_KANS = 4;
/** 配牌に使う枚数と，その後にツモに使う枚数 */
export const DEALT = 52;
const DRAWS = 70;

export interface PlayerState {
  /** 手の内の牌(引いた牌を含む) */
  hand: TileId[];
  melds: TableMeld[];
  river: Discard[];
  riichi: RiichiState;
  ippatsu: boolean;
  /** 同巡の見逃しによるフリテン．自分が次に捨てると解消する */
  missedThisTurn: boolean;
  /** リーチ後の見逃しによるフリテン．局の終わりまで続く */
  missedAfterRiichi: boolean;
  /** 責任払いを負う人と，対象の役満 */
  liability: { readonly seat: Seat; readonly yakuman: '大三元' | '大四喜' } | null;
}

export type RoundPhase =
  /** ツモった人の選択待ち */
  | { readonly type: 'turn'; readonly seat: Seat; readonly drawn: TileId; readonly rinshan: boolean }
  /** ポン・チーした人の打牌待ち．forbidden は食い替えになる牌 */
  | { readonly type: 'afterCall'; readonly seat: Seat; readonly forbidden: readonly Kind[] }
  | ReactionPhase
  | { readonly type: 'ended'; readonly result: RoundResult };

/** 捨て牌か加槓への，他家の返答待ち */
export interface ReactionPhase {
  readonly type: 'reaction';
  readonly cause: 'discard' | 'kakan';
  readonly tile: TileId;
  readonly from: Seat;
  /** リーチの宣言牌か(ロンされなければ供託を出す) */
  readonly declaresRiichi: boolean;
  /** ロンされなければ成立する途中流局 */
  readonly abort: AbortReason | null;
  /** 席ごとの選択肢．空なら返答は不要 */
  readonly options: readonly (readonly Action[])[];
  readonly responses: readonly (Action | null)[];
  /** この牌で和了形になる席(見逃しの判定に使う) */
  readonly completes: readonly boolean[];
}

export interface RoundState {
  readonly wall: Wall;
  readonly dealer: Seat;
  readonly roundWind: Wind;
  readonly honba: number;
  deposits: number;
  scores: number[];
  players: PlayerState[];
  phase: RoundPhase;
  /** 山から引いた枚数(嶺上牌を除く) */
  drawCount: number;
  kanCount: number;
  /** 見えているドラ表示牌の枚数 */
  doraCount: number;
  /** 明槓したが，まだめくっていない槓ドラの枚数 */
  pendingDora: number;
  /** 鳴きや暗槓があったか．天和，両立直，九種九牌などの条件になる */
  interrupted: boolean;
}

export type GameLength = 'tonpu' | 'hanchan';

export interface GameState {
  readonly length: GameLength;
  readonly seed: Seed;
  /** 起家 */
  readonly initialDealer: Seat;
  /** 東1局=0 … 南4局=7 */
  readonly kyoku: number;
  /** 連荘も含めた通し番号．山の乱数に使う */
  readonly roundIndex: number;
  readonly round: RoundState;
  /** playing:局の途中  agariyame:親の選択待ち  roundOver:次の局へ進める  finished:終局 */
  readonly status: 'playing' | 'agariyame' | 'roundOver' | 'finished';
  readonly standings: readonly Standing[] | null;
}

export const seatAfter = (seat: Seat, n = 1): Seat => ((seat + n) % 4) as Seat;
/** from から見て to が何人先か(下家=1，対面=2，上家=3) */
export const distance = (from: Seat, to: Seat): number => (to - from + 4) % 4;
export const seatWind = (r: RoundState, seat: Seat): Wind => distance(r.dealer, seat) as Wind;

/** 嶺上牌を1枚使うたびに，山の最後の1枚が王牌に移るので，引ける枚数も1減る */
export const wallRemaining = (r: RoundState): number => DRAWS - r.drawCount - r.kanCount;

/** 鳴きのない1巡目で，まだ捨てていないか */
export const isFirstTurn = (r: RoundState, seat: Seat): boolean => !r.interrupted && r.players[seat].river.length === 0;
