import type { Action, PlayerView } from '../engine/public.ts';

/**
 * 打ち手．CPU はこのインターフェースを実装する．
 * 見える情報(view)と合法手の一覧だけを受け取り，合法手の中から1つを返す．
 * 計算に時間のかかる AI も使えるよう，Promise を返してもよい．
 */
export interface Agent {
  readonly name: string;
  decide(view: PlayerView, legal: readonly Action[]): Action | Promise<Action>;
}
