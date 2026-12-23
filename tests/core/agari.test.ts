import { describe, expect, it } from 'vitest';
import { decompose, isDiscardFuriten, waitsOf } from '../../src/core/agari.ts';
import { formatKind, parseTiles } from '../../src/core/notation.ts';
import { countKinds, type TileId } from '../../src/core/tiles.ts';
import { parseMeld, type MeldText } from '../helpers.ts';

function waits(hand: string, ...melds: MeldText[]): string {
  const used = new Set<TileId>();
  const concealed = parseTiles(hand, used);
  return waitsOf(concealed, melds.map((m) => parseMeld(m, used))).map(formatKind).join(' ');
}

describe('待ち牌', () => {
  it.each([
    ['両面', '123567m345p67s99s', '5s 8s'],
    ['嵌張', '123m456p78957s99p', '6s'],
    ['辺張', '12m456789p567s99s', '3m'],
    ['シャンポン', '222345m444p66s88s', '6s 8s'],
    ['単騎', '123456789m234p5s', '5s'],
    ['ノベタン(2345)', '2345m123p456s777z', '2m 5m'],
    ['三面張(23456)', '23456m123p456s77z', '1m 4m 7m'],
    ['両面+単騎(4445)', '4445m123p456s777z', '3m 5m 6m'],
    ['七対子', '1133m5577p22s11z5z', '5z'],
    ['国士無双13面', '19m19p19s1234567z', '1m 9m 1p 9p 1s 9s 1z 2z 3z 4z 5z 6z 7z'],
    ['国士無双1面', '119m19p19s123456z', '7z'],
    ['純正九蓮宝燈は9面', '1112345678999m', '1m 2m 3m 4m 5m 6m 7m 8m 9m'],
    ['テンパイしていない', '1357m2468p1357s1z', ''],
  ])('%s: %s', (_, hand, expected) => expect(waits(hand)).toBe(expected));

  it('自分で4枚使っている牌は待ちにならない', () => {
    // 手の内の1m 4枚が 111m+単騎の1m になる形．5枚目は存在しない
    expect(waits('1111m234p567s789s')).toBe('');
    // ポンした3枚と手の内の1枚でも同じ
    expect(waits('1m234p567s789s', 'pon 111m')).toBe('');
  });
});

describe('面子分解', () => {
  it('222333444 は刻子3つと順子3つの2通り', () => {
    const c = countKinds(parseTiles('222333444m55p678s'));
    expect(decompose(c, 0)).toHaveLength(2);
  });
  it('枚数が合わなければ分解しない', () => {
    expect(decompose(countKinds(parseTiles('123m')), 0)).toEqual([]);
  });
});

describe('捨て牌によるフリテン', () => {
  const furiten = (hand: string, discards: string) => {
    const used = new Set<TileId>();
    return isDiscardFuriten(waitsOf(parseTiles(hand, used), []), parseTiles(discards, used));
  };
  // 5s-8s 待ち．8s なら平和になる
  const hand = '123567m345p67s99s';
  it('待ち牌を捨てていなければフリテンではない', () => expect(furiten(hand, '1z9p6s')).toBe(false));
  it('待ちの片方だけ捨てていても，待ち全体がフリテン', () => expect(furiten(hand, '1z5s')).toBe(true));
  it('赤い5を捨てていても同じ種類として扱う', () => expect(furiten(hand, '0s')).toBe(true));
  it('役が付かない側の待ちを捨てていてもフリテン', () => {
    // 23m で 1m-4m 待ち．断么九は 4m だけで成立するが，1m を捨てていれば 4m もロンできない
    expect(furiten('23567m345p678s88p', '1m')).toBe(true);
  });
  it('三面張の端を捨てていてもフリテン', () => expect(furiten('23456m123p456s77z', '7m')).toBe(true));
  it('七対子の待ちを捨てていればフリテン', () => expect(furiten('1133m5577p22s11z5z', '5z')).toBe(true));
});
