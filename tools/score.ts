/**
 * 和了の点数を調べるコマンド．使い方は npm run score で表示される．
 */
import { parseArgs } from 'node:util';
import type { Meld } from '../src/core/agari.ts';
import { parseTiles } from '../src/core/notation.ts';
import { winPayment } from '../src/core/payment.ts';
import { evaluateWin } from '../src/core/score.ts';
import type { TileId } from '../src/core/tiles.ts';

const USAGE = `使い方: npm run score -- <和了牌を除く手牌> <和了牌> <ron|tsumo> [設定]
  例: npm run score -- 222345m444p66s88s 6s ron
  牌: m=萬子 p=筒子 s=索子 z=字牌(1東2南3西4北5白6發7中)，0=赤5
  設定: --dealer(親) --riichi --meld "pon 555z"(複数可) --dora 1m(表示牌)
  鳴きの種類: chi pon daiminkan kakan ankan．場は東場，子は南家とする`;

const TYPES: readonly string[] = ['chi', 'pon', 'daiminkan', 'kakan', 'ankan'] satisfies Meld['type'][];

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      dealer: { type: 'boolean', default: false },
      riichi: { type: 'boolean', default: false },
      meld: { type: 'string', multiple: true, default: [] },
      dora: { type: 'string', default: '' },
    },
  });
  const [hand, win, by] = positionals;
  if (!hand || !win || (by !== 'ron' && by !== 'tsumo')) throw new Error(USAGE);
  const used = new Set<TileId>();
  const concealed = parseTiles(hand, used);
  const melds = values.meld.map((text): Meld => {
    const [type, tiles] = text.split(' ');
    if (!TYPES.includes(type) || !tiles) throw new Error(`鳴きの指定が不正です: ${text}`);
    return { type: type as Meld['type'], tiles: parseTiles(tiles, used) };
  });
  if (values.riichi && melds.some((m) => m.type !== 'ankan')) throw new Error('鳴いた手ではリーチできません');
  if (concealed.length !== 13 - 3 * melds.length) {
    throw new Error(`手牌は ${13 - 3 * melds.length} 枚必要です(今は ${concealed.length} 枚)`);
  }
  const [winTile] = parseTiles(win, used);
  const r = evaluateWin({
    concealed: [...concealed, winTile], melds, winTile, winBy: by,
    seatWind: values.dealer ? 0 : 1, roundWind: 0, riichi: values.riichi ? 'riichi' : 'none',
    ippatsu: false, rinshan: false, chankan: false, lastTile: false, firstDraw: false,
    doraIndicators: parseTiles(values.dora, used), uraIndicators: [],
  });
  if (!r) {
    console.log('和了できません(形ができていないか，役がありません)');
  } else {
    const winner = values.dealer ? 0 : 1;
    const d = winPayment({ base: r.base, winner, dealer: 0, loser: by === 'ron' ? 2 : null, honba: 0, deposits: 0 });
    if (r.yakuman.length > 0) {
      console.log(`役: ${r.yakuman.join('，')}`);
    } else {
      const dora = r.dora.dora + r.dora.red;
      console.log(`役: ${r.yaku.map((y) => `${y.name} ${y.han}翻`).join('，')}${dora ? `，ドラ ${dora}翻` : ''}`);
      console.log(`符: ${r.fu.items.map((i) => `${i.label}${i.fu}`).join(' + ')} = ${r.fu.raw} → ${r.fu.fu}符`);
    }
    console.log(`合計: ${r.han ? `${r.fu.fu}符${r.han}翻 ` : ''}${r.limit ?? ''}  基本点 ${r.base}`);
    if (by === 'ron') console.log(`支払い: 放銃者が ${-d[2]} 点`);
    else if (values.dealer) console.log(`支払い: 子が ${-d[1]} 点ずつ`);
    else console.log(`支払い: 子が ${-d[2]} 点ずつ，親が ${-d[0]} 点`);
  }
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
