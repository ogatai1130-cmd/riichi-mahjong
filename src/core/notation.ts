/**
 * 牌の文字表記．例: "123m055p77z"
 * m=萬子 p=筒子 s=索子 z=字牌(1〜7 = 東南西北白發中)．0 は赤の5．
 */
import { isRed, kindOf, numberOf, suitOf, type Kind, type TileId } from './tiles.ts';

const SUITS = 'mpsz';

/**
 * 文字表記を実物の牌に変換する．
 * used を共有すると，手牌と副露のように分けて書いた牌にも同じ実物が割り当てられない．
 */
export function parseTiles(text: string, used: Set<TileId> = new Set()): TileId[] {
  const result: TileId[] = [];
  let digits: string[] = [];
  for (const ch of text.replace(/\s/g, '')) {
    if (ch >= '0' && ch <= '9') {
      digits.push(ch);
      continue;
    }
    const suit = SUITS.indexOf(ch);
    if (suit < 0 || digits.length === 0) throw new Error(`牌の表記が不正です: ${text}`);
    for (const d of digits) result.push(allocate(suit, Number(d), used, text));
    digits = [];
  }
  if (digits.length > 0) throw new Error(`末尾に m/p/s/z がありません: ${text}`);
  return result;
}

function allocate(suit: number, digit: number, used: Set<TileId>, text: string): TileId {
  const wantRed = digit === 0;
  const n = wantRed ? 5 : digit;
  if (suit === 3 && (wantRed || n > 7)) throw new Error(`字牌は 1〜7 です: ${text}`);
  const kind = suit * 9 + n - 1;
  for (let id = kind * 4; id < kind * 4 + 4; id++) {
    if (isRed(id) === wantRed && !used.has(id)) {
      used.add(id);
      return id;
    }
  }
  throw new Error(`${digit}${SUITS[suit]} の枚数が多すぎます(赤の5は 0 と書きます): ${text}`);
}

export const parseKind = (text: string): Kind => kindOf(parseTiles(text)[0]);

export const formatKind = (k: Kind): string => `${numberOf(k)}${SUITS[suitOf(k)]}`;

/** 種類順に並べ，同じ色をまとめて表記する */
export function formatTiles(ids: readonly TileId[]): string {
  let out = '';
  const sorted = [...ids].sort((a, b) => a - b);
  sorted.forEach((id, i) => {
    const suit = suitOf(kindOf(id));
    out += isRed(id) ? '0' : String(numberOf(kindOf(id)));
    const next = sorted[i + 1];
    if (next === undefined || suitOf(kindOf(next)) !== suit) out += SUITS[suit];
  });
  return out;
}
