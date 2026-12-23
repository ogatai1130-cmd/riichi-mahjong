import type { Meld } from '../src/core/agari.ts';
import { parseTiles } from '../src/core/notation.ts';
import type { TileId } from '../src/core/tiles.ts';
import type { WinContext } from '../src/core/yaku.ts';
import type { ScoreCase } from './core/score-cases.ts';

export type MeldText = `${Meld['type']} ${string}`;

export function parseMeld(text: MeldText, used: Set<TileId>): Meld {
  const [type, tiles] = text.split(' ') as [Meld['type'], string];
  // 5の槓子などで赤を書き忘れたときは parseTiles が例外を出す
  return { type, tiles: parseTiles(tiles, used) };
}

const WINDS = { 東: 0, 南: 1, 西: 2, 北: 3 } as const;

export function contextOf(c: ScoreCase): WinContext {
  const used = new Set<TileId>();
  const hand = parseTiles(c.hand, used);
  const melds = (c.melds ?? []).map((m) => parseMeld(m, used));
  const [winTile] = parseTiles(c.win, used);
  const has = (f: NonNullable<ScoreCase['flags']>[number]) => c.flags?.includes(f) ?? false;
  return {
    concealed: [...hand, winTile],
    melds,
    winTile,
    winBy: c.by,
    seatWind: WINDS[c.seat ?? '南'],
    roundWind: WINDS[c.round ?? '東'],
    riichi: c.riichi ?? 'none',
    ippatsu: has('ippatsu'),
    rinshan: has('rinshan'),
    chankan: has('chankan'),
    lastTile: has('lastTile'),
    firstDraw: has('firstDraw'),
    doraIndicators: parseTiles(c.dora ?? '', used),
    uraIndicators: parseTiles(c.ura ?? '', used),
  };
}
