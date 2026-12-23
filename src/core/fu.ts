/** 符の計算．内訳も返し，画面で説明できるようにする． */
import { isClosed } from './agari.ts';
import { EAST, HAKU, isYaochu } from './tiles.ts';
import { isPinfu, type Reading, type WinContext } from './yaku.ts';

export interface FuItem {
  readonly label: string;
  readonly fu: number;
}

export interface FuResult {
  readonly items: readonly FuItem[];
  /** 切り上げ前の合計 */
  readonly raw: number;
  /** 点数計算に使う符 */
  readonly fu: number;
}

export function calculateFu(r: Reading, ctx: WinContext): FuResult {
  if (r.shape === 'chiitoitsu') return { items: [{ label: '七対子', fu: 25 }], raw: 25, fu: 25 };
  if (r.shape === 'kokushi') return { items: [], raw: 0, fu: 0 }; // 役満なので符は使わない

  const tsumo = ctx.winBy === 'tsumo';
  const items: FuItem[] = [{ label: '副底', fu: 20 }];
  const add = (label: string, fu: number) => {
    if (fu > 0) items.push({ label, fu });
  };

  if (!tsumo && isClosed(ctx.melds)) add('門前ロン', 10);

  for (const g of r.groups) {
    if (g.type === 'run') continue;
    // 基準は中張牌の明刻2符．么九牌，暗刻，槓子の順に2倍，2倍，4倍になる
    const fu = 2 * (isYaochu(g.kind) ? 2 : 1) * (g.concealed ? 2 : 1) * (g.kan ? 4 : 1);
    add(`${isYaochu(g.kind) ? '么九牌' : '中張牌'}の${g.concealed ? '暗' : '明'}${g.kan ? '槓' : '刻'}`, fu);
  }

  // 場風と自風が重なる牌(連風牌)は2符ずつ，合計4符
  if (r.head >= HAKU) add('役牌の雀頭(三元牌)', 2);
  if (r.head === EAST + ctx.roundWind) add('役牌の雀頭(場風)', 2);
  if (r.head === EAST + ctx.seatWind) add('役牌の雀頭(自風)', 2);

  if (r.wait === 'kanchan') add('嵌張待ち', 2);
  if (r.wait === 'penchan') add('辺張待ち', 2);
  if (r.wait === 'tanki') add('単騎待ち', 2);

  // 平和をツモったときは，ツモの2符を付けない
  if (tsumo && !isPinfu(r, ctx)) add('ツモ', 2);

  const raw = items.reduce((n, i) => n + i.fu, 0);
  // 符が何も付かない鳴いた手のロンは，20符ではなく30符とする
  const fu = raw === 20 && !isPinfu(r, ctx) ? 30 : Math.ceil(raw / 10) * 10;
  return { items, raw, fu };
}
