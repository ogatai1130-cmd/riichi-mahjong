import { describe, expect, it } from 'vitest';
import { isAgari } from '../../src/core/agari.ts';
import { formatKind, parseTiles } from '../../src/core/notation.ts';
import { createRandom, seedFrom, shuffled } from '../../src/core/random.ts';
import { acceptance, chiitoitsuShanten, kokushiShanten, shanten, standardShanten } from '../../src/core/shanten.ts';
import { countKinds, KIND_COUNT } from '../../src/core/tiles.ts';

const counts = (text: string) => countKinds(parseTiles(text));

describe('向聴数', () => {
  it.each([
    ['和了形', '123567m345p678s99s', -1],
    ['テンパイ', '123567m345p67s99s', 0],
    // 123m 567m 345p が完成．67s と 99s のほかに孤立牌が1枚ではなく，雀頭がない形
    ['一向聴(雀頭も4つ目の面子もない)', '123567m345p67s1z3z', 1],
    ['七対子の一向聴', '1133m5577p22s1z5z6z', 1],
    // 么九牌11種で雀頭なし: 13-11=2．当初は1と誤算しており，確認を取って訂正した
    ['国士無双の二向聴', '19m19p19s12345z55m', 2],
    // 么九牌12種で雀頭なし: 13-12=1
    ['国士無双の一向聴', '19m19p19s123456z5m', 1],
  ])('%s', (_, hand, expected) => expect(shanten(counts(hand), 0)).toBe(expected));

  it('すべて孤立した手は，4面子1雀頭まで8向聴．七対子なら6向聴', () => {
    const c = counts('147m258p369s1234z');
    expect(standardShanten(c, 0)).toBe(8);
    expect(chiitoitsuShanten(c)).toBe(6);
    expect(kokushiShanten(c)).toBe(7); // 1m 9s 1z2z3z4z の6種．13-6=7
  });
  it('同じ牌4枚で待つ形はテンパイとしない(5枚目がないため)', () => {
    expect(standardShanten(counts('1111m234p567s789s'), 0)).toBe(1);
  });
  it('受け入れを求める', () => {
    expect(acceptance(counts('123567m345p67s99s'), 0).map(formatKind)).toEqual(['5s', '8s']);
  });
});

/**
 * 定義との一致を調べる．
 * 1枚引いて1枚捨てると向聴数は高々1しか減らず，和了形でなければ必ず1減らせる手順がある．
 * 和了形(-1)が正しいことと合わせると，すべての向聴数が正しいことになる．
 */
it('無作為の500手で，向聴数が定義と一致する', { timeout: 60_000 }, () => {
  const random = createRandom(seedFrom('shanten'));
  const tiles = Array.from({ length: 136 }, (_, i) => i);
  for (let n = 0; n < 500; n++) {
    const melds = n % 5;
    // 半分は1色と字牌だけから配り，低い向聴数も調べる
    const pool = n % 2 ? tiles : tiles.filter((t) => t < 36 || t >= 108);
    let c = countKinds(shuffled(pool, random).slice(0, 13 - 3 * melds));
    for (let s = shanten(c, melds); ; s--) {
      let best = 99;
      let next = c;
      for (let draw = 0; draw < KIND_COUNT; draw++) {
        if (c[draw] >= 4) continue;
        const drawn = [...c];
        drawn[draw]++;
        expect(shanten(drawn, melds) === -1).toBe(isAgari(drawn, melds));
        if (s === 0) {
          best = Math.min(best, shanten(drawn, melds));
          continue;
        }
        for (let out = 0; out < KIND_COUNT; out++) {
          if (drawn[out] === 0) continue;
          drawn[out]--;
          const after = shanten(drawn, melds);
          if (after < best) {
            best = after;
            next = [...drawn];
          }
          drawn[out]++;
        }
      }
      expect(best).toBe(s - 1);
      if (s === 0) break;
      c = next;
    }
  }
});
