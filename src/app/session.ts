/**
 * 人間1人と CPU 3人の対局を進める係．React には依存しない．
 *
 * 画面には，人間の席から見える情報(PlayerView)と合法手だけを渡す．
 * 全情報を持つ GameState はこのクラスの外に出さない．
 */
import type { Agent } from '../ai/agent.ts';
import type { Seed } from '../core/random.ts';
import { advance, applyAction, createGame, pendingDecisions } from '../engine/game.ts';
import type { Action, PlayerView, Seat } from '../engine/public.ts';
import type { GameLength, GameState } from '../engine/state.ts';
import { viewFor } from '../engine/view.ts';
import { serializeGame } from './save.ts';

export const HUMAN: Seat = 0;

export type Speed = 'normal' | 'fast';

/** 「ポン」「リーチ」などの発声．id は同じ発声が続いても区別するための番号 */
export interface Announcement {
  readonly id: number;
  readonly seat: Seat;
  readonly text: string;
}

export interface Snapshot {
  readonly view: PlayerView;
  /** 人間が今選べる行動．空なら相手の番 */
  readonly legal: readonly Action[];
  /** 局の結果を表示して，人間の確認を待っている */
  readonly roundOver: boolean;
  readonly finished: boolean;
  readonly announcements: readonly Announcement[];
  /** 不具合で止まったときの説明 */
  readonly error: string | null;
}

export interface SessionOptions {
  /** 新しい対局の条件，または途中保存から読んだ対局 */
  readonly start: { readonly length: GameLength; readonly seed: Seed } | GameState;
  /** 席1〜3の打ち手 */
  readonly opponents: readonly [Agent, Agent, Agent];
  /** 待ち時間．テストでは待たない関数に差し替える */
  readonly wait: (ms: number) => Promise<void>;
  /** 状態が変わるたびに，途中保存用の文字列を渡す．終局や不具合で続きがなくなれば null */
  readonly onSave?: (data: string | null) => void;
}

const DELAY = { normal: { discard: 550, call: 900, auto: 450 }, fast: { discard: 180, call: 450, auto: 180 } } as const;

const VOICE: Partial<Record<Action['type'], string>> = {
  riichi: 'リーチ', ankan: 'カン', kakan: 'カン', daiminkan: 'カン', pon: 'ポン', chi: 'チー',
  ron: 'ロン', tsumo: 'ツモ', nineTerminals: '九種九牌',
};

export class GameSession {
  #game: GameState;
  #snapshot: Snapshot;
  #announcements: readonly Announcement[] = [];
  #nextId = 1;
  #error: string | null = null;
  #listeners = new Set<() => void>();
  /** 人間の返答を待っている間だけ入る */
  #resolveHuman: ((action: Action) => void) | null = null;
  #resolveNext: (() => void) | null = null;
  #stopped = false;
  readonly #options: SessionOptions;

  speed: Speed = 'normal';
  /** 鳴きの確認を省いて，自動で見送る(ロンは必ず確認する) */
  skipCalls = false;

  constructor(options: SessionOptions) {
    this.#options = options;
    this.#game = 'round' in options.start ? options.start : createGame(options.start);
    this.#snapshot = this.#makeSnapshot();
  }

  // 画面側(useSyncExternalStore)から使う
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };
  readonly getSnapshot = (): Snapshot => this.#snapshot;

  /** 人間の行動を伝える．求められていないときの操作(連打など)は無視する */
  act(action: Action): void {
    const resolve = this.#resolveHuman;
    this.#resolveHuman = null;
    resolve?.(action);
  }

  /** 局の結果を閉じて次へ進む */
  next(): void {
    const resolve = this.#resolveNext;
    this.#resolveNext = null;
    resolve?.();
  }

  /** 対局をやめる．以後は状態を更新しない */
  stop(): void {
    this.#stopped = true;
    this.#listeners.clear();
  }

  /** 終局まで進める */
  async run(): Promise<void> {
    try {
      while (this.#game.status !== 'finished' && !this.#stopped) {
        if (this.#game.status === 'roundOver') {
          const closed = new Promise<void>((resolve) => (this.#resolveNext = resolve));
          this.#publish();
          await closed;
          this.#announcements = [];
          this.#update(advance(this.#game));
        } else {
          await this.#step();
        }
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      this.#error = `${message} (seed=${this.#game.seed.join()})`;
      if (!this.#stopped) this.#options.onSave?.(null); // 同じ場面で止まり続けないよう，続きは残さない
      this.#publish();
    }
  }

  async #step(): Promise<void> {
    const game = this.#game;
    const { discard, call, auto } = DELAY[this.speed];
    const decisions = pendingDecisions(game);
    const mine = decisions.find((d) => d.seat === HUMAN);
    const reacting = game.round.phase.type === 'reaction';

    // 互いの返答を知らない状態で決めるよう，全員に同じ局面を渡す
    const chosen = decisions.map(async ({ seat, actions }) => {
      if (seat !== HUMAN) return { seat, action: await this.#options.opponents[seat - 1].decide(viewFor(game, seat), actions) };
      const automatic = this.#automatic(actions);
      if (automatic) {
        if (!reacting) await this.#options.wait(auto);
        return { seat, action: automatic };
      }
      return { seat, action: await this.#askHuman(actions) };
    });
    if (!mine) await this.#options.wait(reacting ? 0 : discard);
    const actions = await Promise.all(chosen);
    if (this.#stopped) return;

    let next = game;
    for (const { seat, action } of actions) next = applyAction(next, seat, action);
    // 結果の画面を見たうえで続行を選んだので，もう一度の確認は求めない
    if (mine && next.status === 'roundOver' && actions.some((a) => a.action.type === 'continueGame')) next = advance(next);
    const voices = this.#voicesOf(actions, next);
    this.#announcements = voices;
    this.#update(next);
    if (voices.length > 0) await this.#options.wait(call);
  }

  /** 選ぶ余地がない場面では，人間に尋ねずに進める */
  #automatic(actions: readonly Action[]): Action | null {
    const riichi = this.#game.round.players[HUMAN].riichi !== 'none';
    if (riichi && actions.length === 1 && actions[0].type === 'discard') return actions[0];
    const pass = actions.find((a) => a.type === 'pass');
    return this.skipCalls && pass && !actions.some((a) => a.type === 'ron') ? pass : null;
  }

  async #askHuman(actions: readonly Action[]): Promise<Action> {
    const answer = new Promise<Action>((resolve) => (this.#resolveHuman = resolve));
    this.#publish(actions);
    const action = await answer;
    this.#publish();
    return action;
  }

  /** 優先順位で負けた鳴きは成立していないので，発声に含めない */
  #voicesOf(actions: readonly { seat: Seat; action: Action }[], next: GameState): Announcement[] {
    const { phase } = next.round;
    const succeeded = ({ seat, action }: { seat: Seat; action: Action }): boolean => {
      if (action.type === 'pon' || action.type === 'chi' || action.type === 'daiminkan') {
        return (phase.type === 'afterCall' || phase.type === 'turn') && phase.seat === seat;
      }
      return true;
    };
    return actions
      .filter((a) => VOICE[a.action.type] !== undefined && succeeded(a))
      .map(({ seat, action }) => ({ id: this.#nextId++, seat, text: VOICE[action.type]! }));
  }

  #update(game: GameState): void {
    if (this.#stopped) return;
    this.#game = game;
    this.#options.onSave?.(game.status === 'finished' ? null : serializeGame(game));
    this.#publish();
  }

  #publish(legal: readonly Action[] = []): void {
    if (this.#stopped) return;
    this.#snapshot = this.#makeSnapshot(legal);
    for (const listener of this.#listeners) listener();
  }

  #makeSnapshot(legal: readonly Action[] = []): Snapshot {
    return {
      view: viewFor(this.#game, HUMAN),
      legal,
      roundOver: this.#game.status === 'roundOver' && this.#resolveNext !== null,
      finished: this.#game.status === 'finished',
      announcements: this.#announcements,
      error: this.#error,
    };
  }
}
