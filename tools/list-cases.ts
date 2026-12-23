/** 手計算の例(tests/core/score-cases.ts)を読みやすい表にして標準出力に書く */
import { SCORE_CASES } from '../tests/core/score-cases.ts';

console.log(`# 手計算の例の一覧

\`tests/core/score-cases.ts\` から \`npm run --silent docs:cases > docs/scoring-examples.md\` で作った表です．
期待値は実装を動かす前に手で計算し，実装の結果と一致することをテストしています．
東場の南家(子)が基本です．m=萬子，p=筒子，s=索子，z=字牌(1東2南3西4北5白6發7中)，0=赤5．`);
let group = '';
for (const c of SCORE_CASES) {
  if (c.group !== group) {
    group = c.group;
    console.log(`\n## ${group}\n\n| 内容 | 手牌 + 和了牌 | 計算 | 支払い |\n|---|---|---|---|`);
  }
  const extra = [c.seat && `${c.seat}家`, c.riichi === 'riichi' && 'リーチ', c.dora && `ドラ表示 ${c.dora}`, c.ura && `裏ドラ表示 ${c.ura}`]
    .filter(Boolean).join('，');
  const hand = [c.hand, ...(c.melds ?? []).map((m) => `[${m}]`)].join(' ');
  const pay = c.expect.pay;
  const paid = typeof pay === 'number' ? `${pay}` : pay.length === 1 ? `子 ${pay[0]} ずつ` : `子 ${pay[0]} / 親 ${pay[1]}`;
  console.log(`| ${c.title} | \`${hand}\` + \`${c.win}\` ${c.by === 'ron' ? 'ロン' : 'ツモ'}${extra ? `(${extra})` : ''} | ${c.calc} | ${paid} |`);
}
