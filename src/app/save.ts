/**
 * 対局の途中保存．GameState は関数や Map を含まない普通のデータなので，そのまま JSON にできる．
 * 保存する文字列には全員の手牌と山が入る．画面側は中身を読まず，保管と受け渡しだけを行う．
 */
import { pendingDecisions } from '../engine/game.ts';
import { checkInvariants } from '../engine/invariants.ts';
import type { GameState } from '../engine/state.ts';
import { viewFor } from '../engine/view.ts';

/** GameState の形やルールの処理を変えたら1つ増やす．古い保存は読み込まずに捨てる */
const VERSION = 1;

export const serializeGame = (game: GameState): string => JSON.stringify({ version: VERSION, game });

/** 読めない，壊れている，版が違う，または終局済みなら null */
export function parseGame(text: string): GameState | null {
  try {
    const { version, game } = JSON.parse(text) as { version: number; game: GameState };
    if (version !== VERSION || !['playing', 'agariyame', 'roundOver'].includes(game.status)) return null;
    // 途中が欠けたデータでは，ここで例外か整合性エラーになる
    checkInvariants(game);
    pendingDecisions(game);
    viewFor(game, 0);
    return game;
  } catch {
    return null;
  }
}
