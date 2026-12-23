/**
 * だれに見せてもよい情報の型．
 *
 * CPU(ai フォルダ)が engine から import してよいのは，このファイルだけ．
 * 山や他家の手牌を含む型は state.ts に置き，ここには書かない．
 */
import type { Meld } from '../core/agari.ts';
import type { Deltas, Seat } from '../core/payment.ts';
import type { WinResult } from '../core/score.ts';
import type { Kind, TileId, Wind } from '../core/tiles.ts';

export type { Deltas, Seat };

/** プレイヤーが選べる行動 */
export type Action =
  // 自分の手番
  | { readonly type: 'discard'; readonly tile: TileId }
  | { readonly type: 'riichi'; readonly tile: TileId }
  | { readonly type: 'ankan'; readonly kind: Kind }
  | { readonly type: 'kakan'; readonly tile: TileId }
  | { readonly type: 'tsumo' }
  | { readonly type: 'nineTerminals' }
  // 他家の牌への反応．tiles は手の内から出す牌
  | { readonly type: 'ron' }
  | { readonly type: 'pon'; readonly tiles: readonly [TileId, TileId] }
  | { readonly type: 'chi'; readonly tiles: readonly [TileId, TileId] }
  | { readonly type: 'daiminkan' }
  | { readonly type: 'pass' }
  // オーラスの親のあがり止め
  | { readonly type: 'finishGame' }
  | { readonly type: 'continueGame' };

export interface Decision {
  readonly seat: Seat;
  readonly actions: readonly Action[];
}

export interface TableMeld extends Meld {
  /** 鳴いた相手．暗槓では null */
  readonly from: Seat | null;
  readonly calledTile: TileId | null;
}

export interface Discard {
  readonly tile: TileId;
  /** 引いた牌をそのまま捨てたか */
  readonly tsumogiri: boolean;
  /** リーチの宣言牌か */
  readonly riichi: boolean;
  /** 鳴かれた牌なら鳴いた人 */
  readonly calledBy: Seat | null;
  /** 局の中で何番目の捨て牌か(0から)．リーチの後に通った牌を知るのに使う */
  readonly order: number;
}

export type RiichiState = 'none' | 'riichi' | 'double';

export type AbortReason = '九種九牌' | '四風連打' | '四家立直' | '四槓散了' | '三家和';

/** 局の結果．和了した人とテンパイの人の手牌は，規則により公開される */
export type RoundResult =
  | { readonly type: 'win'; readonly loser: Seat | null; readonly wins: readonly WinRecord[]; readonly deltas: Deltas }
  | {
      readonly type: 'exhaustive';
      /** テンパイしていた人の手牌．ノーテンなら null */
      readonly tenpaiHands: readonly (readonly TileId[] | null)[];
      /** 流し満貫の人 */
      readonly nagashi: readonly Seat[];
      readonly deltas: Deltas;
    }
  | { readonly type: 'abort'; readonly reason: AbortReason; readonly deltas: Deltas };

export interface WinRecord {
  readonly seat: Seat;
  /** 和了牌を含む手の内 */
  readonly concealed: readonly TileId[];
  readonly winTile: TileId;
  readonly result: WinResult;
  readonly deltas: Deltas;
  /** 責任払いを負う人 */
  readonly liable: Seat | null;
  /** リーチした人だけに公開する裏ドラ表示牌 */
  readonly uraIndicators: readonly TileId[];
}

export interface Standing {
  readonly seat: Seat;
  readonly rank: 1 | 2 | 3 | 4;
  readonly score: number;
  /** ウマとオカを含む最終成績 */
  readonly points: number;
}

/** 4人とも公開されている情報 */
export interface PublicPlayer {
  readonly seat: Seat;
  readonly wind: Wind;
  readonly score: number;
  readonly handCount: number;
  readonly melds: readonly TableMeld[];
  readonly river: readonly Discard[];
  readonly riichi: RiichiState;
  readonly ippatsu: boolean;
}

/** その人だけに見える情報 */
export interface OwnInfo {
  readonly hand: readonly TileId[];
  /** 今引いた牌．hand にも含まれる */
  readonly drawn: TileId | null;
  readonly furiten: boolean;
}

export type ViewPhase =
  | { readonly type: 'turn'; readonly seat: Seat; readonly rinshan: boolean }
  | { readonly type: 'afterCall'; readonly seat: Seat }
  | { readonly type: 'reaction'; readonly cause: 'discard' | 'kakan'; readonly tile: TileId; readonly from: Seat }
  | { readonly type: 'ended'; readonly result: RoundResult };

/** 1人のプレイヤーから見える局面の中身 */
export interface ViewData {
  readonly seat: Seat;
  readonly own: OwnInfo;
  /** 席の番号順の4人(自分を含む) */
  readonly players: readonly PublicPlayer[];
  readonly gameLength: 'tonpu' | 'hanchan';
  /** 東1局=0，東2局=1 … 南4局=7 */
  readonly kyoku: number;
  readonly roundWind: Wind;
  readonly dealer: Seat;
  readonly initialDealer: Seat;
  readonly honba: number;
  readonly deposits: number;
  readonly doraIndicators: readonly TileId[];
  /** ツモできる残り枚数 */
  readonly wallRemaining: number;
  readonly phase: ViewPhase;
  readonly standings: readonly Standing[] | null;
}

declare const viewBrand: unique symbol;

/**
 * CPU や画面に渡す局面．
 * viewBrand は型検査だけに使う印で，engine/view.ts の viewFor だけが付ける．
 * これにより，全情報を持つ GameState などを誤って渡すとコンパイルエラーになる．
 */
export type PlayerView = ViewData & { readonly [viewBrand]: true };
