/** 進行の検査用に，合法手をほぼ無作為に選ぶ打ち手． */
import type { Agent } from '../ai/agent.ts';
import { shanten } from '../core/shanten.ts';
import { countKinds } from '../core/tiles.ts';
import type { Random } from '../core/random.ts';
import type { Action } from '../engine/public.ts';

/**
 * 完全に無作為だと和了がほとんど起きず，和了後の処理を検査できない．
 * そこで skill の割合だけ，向聴数を下げる打牌，リーチ，和了を選ぶ．
 */
export function createRandomAgent(random: Random, skill: number, callRate: number): Agent {
  const chance = (p: number) => random.int(1000) < p * 1000;
  const pick = <T>(items: readonly T[]): T => items[random.int(items.length)];
  return {
    name: '無作為',
    decide(view, legal) {
      const of = (...types: Action['type'][]) => legal.filter((a) => types.includes(a.type));
      const wins = of('tsumo', 'ron');
      if (wins.length > 0 && chance(0.9)) return wins[0];
      const rare = of('ankan', 'kakan', 'daiminkan', 'nineTerminals');
      if (rare.length > 0 && chance(0.7)) return pick(rare);
      const calls = of('pon', 'chi');
      if (of('pass').length > 0) return calls.length > 0 && chance(callRate) ? pick(calls) : of('pass')[0];
      const riichi = of('riichi');
      if (riichi.length > 0 && chance(0.8)) return pick(riichi);
      const discards = of('discard') as Extract<Action, { type: 'discard' }>[];
      if (discards.length === 0) return pick(legal);
      if (!chance(skill)) return pick(discards);
      const melds = view.players[view.seat].melds.length;
      const after = discards.map((a) => shanten(countKinds(view.own.hand.filter((t) => t !== a.tile)), melds));
      const best = Math.min(...after);
      return pick(discards.filter((_, i) => after[i] === best));
    },
  };
}
