/**
 * CPU レベル1．
 * 向聴数と受け入れ枚数だけで打牌を選ぶ．鳴かず，守らず，テンパイすれば必ずリーチする．
 */
import { doraFromIndicator, isHonor, isRed, kindOf, numberOf, type TileId } from '../core/tiles.ts';
import type { Action, PlayerView } from '../engine/public.ts';
import type { Agent } from './agent.ts';
import { rankDiscards } from './efficiency.ts';

export const level1: Agent = {
  name: 'レベル1',
  decide(view, legal) {
    const find = (type: Action['type']) => legal.find((a) => a.type === type);
    // 和了，九種九牌，あがり止めは，できるなら必ず選ぶ．鳴きの機会は見送る
    const fixed = find('tsumo') ?? find('ron') ?? find('nineTerminals') ?? find('finishGame') ?? find('pass');
    if (fixed) return fixed;

    const riichi = legal.filter((a) => a.type === 'riichi');
    if (riichi.length > 0) return { type: 'riichi', tile: chooseDiscard(view, riichi.map((a) => a.tile)) };
    return { type: 'discard', tile: chooseDiscard(view, legal.filter((a) => a.type === 'discard').map((a) => a.tile)) };
  },
};

/** 受け入れ枚数が同じなら，手の価値や形を損ないにくい牌を捨てる */
function chooseDiscard(view: PlayerView, candidates: readonly TileId[]): TileId {
  const options = rankDiscards(view, candidates);
  const best = options.filter((o) => o.acceptCount === options[0].acceptCount);
  const doras = view.doraIndicators.map((t) => doraFromIndicator(kindOf(t)));
  const worth = (tile: TileId): number => {
    const kind = kindOf(tile);
    const dora = doras.filter((d) => d === kind).length + (isRed(tile) ? 1 : 0);
    // 字牌 0，1と9は 1，中央の5は 5
    const centrality = isHonor(kind) ? 0 : Math.min(numberOf(kind), 10 - numberOf(kind));
    return dora * 10 + centrality;
  };
  return best.reduce((a, b) => (worth(b.tile) < worth(a.tile) ? b : a)).tile;
}
