import { describe, expect, it } from 'vitest';
import { formatKind, formatTiles, parseKind, parseTiles } from '../../src/core/notation.ts';
import { createRandom, seedFrom, shuffled } from '../../src/core/random.ts';
import { doraFromIndicator, isRed, kindOf } from '../../src/core/tiles.ts';
import { createWall, dealFrom, wallFromTiles } from '../../src/core/wall.ts';

describe('牌', () => {
  it('赤ドラは各色の5に1枚ずつ', () => {
    const reds = Array.from({ length: 136 }, (_, i) => i).filter(isRed);
    expect(reds.map((t) => formatKind(kindOf(t)))).toEqual(['5m', '5p', '5s']);
  });
  it.each([
    ['1m', '2m'], ['9m', '1m'], ['9p', '1p'], ['9s', '1s'], ['1z', '2z'], ['4z', '1z'], ['5z', '6z'], ['7z', '5z'],
  ])('ドラ表示牌 %s → ドラ %s', (a, b) => expect(formatKind(doraFromIndicator(parseKind(a)))).toBe(b));
  it('表記を往復しても変わらない', () => expect(formatTiles(parseTiles('19m055p123s77z'))).toBe('19m055p123s77z'));
  it('不正な表記は例外にする', () => {
    for (const bad of ['123', 'm', '8z', '5555m', '1x']) expect(() => parseTiles(bad)).toThrow();
  });
});

describe('乱数と山', () => {
  it('同じ seed なら同じ山，違う seed なら違う山', () => {
    const wall = (s: string) => createWall(createRandom(seedFrom(s)));
    expect(wall('a')).toEqual(wall('a'));
    expect(wall('a')).not.toEqual(wall('b'));
  });
  it('136枚が重複も欠けもなく分かれる', () => {
    const w = createWall(createRandom(seedFrom('x')));
    const all = [...w.live, ...w.rinshan, ...w.doraIndicators, ...w.uraIndicators];
    expect([...all].sort((a, b) => a - b)).toEqual(Array.from({ length: 136 }, (_, i) => i));
    const deal = dealFrom(w);
    expect(deal.hands.map((h) => h.length)).toEqual([13, 13, 13, 13]);
    expect(deal.draws).toHaveLength(70);
    expect([...deal.hands.flat(), ...deal.draws]).toEqual(w.live);
  });
  it('重複のある並びからは山を作れない', () => {
    expect(() => wallFromTiles(new Array(136).fill(0))).toThrow();
  });
  it('並べ替えに偏りがない(4要素の24通りをカイ二乗検定)', () => {
    const random = createRandom(seedFrom('uniform'));
    const seen = new Map<string, number>();
    const trials = 24_000;
    for (let i = 0; i < trials; i++) {
      const key = shuffled([0, 1, 2, 3], random).join('');
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    expect(seen.size).toBe(24);
    const expected = trials / 24;
    const chi2 = [...seen.values()].reduce((s, n) => s + (n - expected) ** 2 / expected, 0);
    expect(chi2).toBeLessThan(49.7); // 自由度23，有意水準0.1%
  });
});
