import { HUMAN } from '../app/session.ts';
import { isRed, kindOf, numberOf, suitOf, type Kind, type TileId } from '../core/tiles.ts';
import type { Seat } from '../engine/public.ts';

export const WINDS = ['東', '南', '西', '北'] as const;
export const HONORS = ['東', '南', '西', '北', '白', '發', '中'] as const;
const SUITS = ['萬', '筒', '索'] as const;

export const kindName = (k: Kind): string =>
  suitOf(k) === 3 ? HONORS[numberOf(k) - 1] : `${numberOf(k)}${SUITS[suitOf(k)]}`;
export const tileName = (t: TileId): string => (isRed(t) ? `赤${kindName(kindOf(t))}` : kindName(kindOf(t)));

/** 自分から見た位置．席番号は反時計回りなので，次の席が右(下家)になる */
export const positionOf = (seat: Seat): 0 | 1 | 2 | 3 => ((seat - HUMAN + 4) % 4) as 0 | 1 | 2 | 3;
export const PLAYER_NAMES = ['あなた', '下家', '対面', '上家'] as const;
export const playerName = (seat: Seat): string => PLAYER_NAMES[positionOf(seat)];

export const kyokuName = (kyoku: number): string => `${WINDS[Math.floor(kyoku / 4)]}${(kyoku % 4) + 1}局`;
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
