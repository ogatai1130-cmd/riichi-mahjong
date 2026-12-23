/** 牌の絵．すべてこのファイルで描いた SVG で，外部の画像は使わない． */
import { memo, type ReactElement } from 'react';
import { isRed, kindOf, numberOf, suitOf, type Kind, type TileId } from '../core/tiles.ts';
import { HONORS, tileName } from './labels.ts';

const INK = '#1d2a35';
const RED = '#c0272d';
const GREEN = '#1c7a43';
const BLUE = '#1f5fa8';
const KANJI = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SERIF = "'Hiragino Mincho ProN','Yu Mincho','Noto Serif CJK JP','Noto Serif JP',serif";

// 絵は幅60，高さ80の中に描く
type Point = readonly [number, number];
const [L, C, R] = [16, 30, 44];

const PIN_DOTS: Record<number, readonly Point[]> = {
  2: [[C, 22], [C, 58]],
  3: [[14, 18], [C, 40], [46, 62]],
  4: [[L, 22], [R, 22], [L, 58], [R, 58]],
  5: [[L, 20], [R, 20], [C, 40], [L, 60], [R, 60]],
  6: [[L, 18], [R, 18], [L, 42], [R, 42], [L, 62], [R, 62]],
  7: [[13, 13], [C, 21], [47, 29], [L, 48], [R, 48], [L, 66], [R, 66]],
  8: [[L, 13], [R, 13], [L, 31], [R, 31], [L, 49], [R, 49], [L, 67], [R, 67]],
  9: [[13, 17], [C, 17], [47, 17], [13, 40], [C, 40], [47, 40], [13, 63], [C, 63], [47, 63]],
};
const PIN_COLORS: Record<number, (i: number) => string> = {
  2: (i) => [GREEN, BLUE][i],
  3: (i) => [BLUE, RED, GREEN][i],
  4: (i) => (i === 0 || i === 3 ? BLUE : GREEN),
  5: (i) => (i === 2 ? RED : i === 0 || i === 4 ? BLUE : GREEN),
  6: (i) => (i < 2 ? GREEN : RED),
  7: (i) => (i < 3 ? GREEN : RED),
  8: () => BLUE,
  9: (i) => [GREEN, RED, BLUE][Math.floor(i / 3)],
};

function Pin({ n, red }: { n: number; red: boolean }): ReactElement {
  if (n === 1) {
    return (
      <g fill="none">
        <circle cx={C} cy={40} r={21} stroke={GREEN} strokeWidth={4} />
        <circle cx={C} cy={40} r={13} stroke={BLUE} strokeWidth={4} strokeDasharray="5 3.2" />
        <circle cx={C} cy={40} r={6} fill={RED} />
      </g>
    );
  }
  const r = n <= 4 ? 10 : n <= 6 ? 9 : 7.5;
  return (
    <>
      {PIN_DOTS[n].map(([x, y], i) => {
        const color = red ? RED : PIN_COLORS[n](i);
        return (
          <g key={i}>
            <circle cx={x} cy={y} r={r - 1.2} fill="none" stroke={color} strokeWidth={2.4} />
            <circle cx={x} cy={y} r={r * 0.42} fill={color} />
          </g>
        );
      })}
    </>
  );
}

/** 索子1本．上，左右の位置と長さ，色を並べる */
type Stick = readonly [x: number, y: number, length: number, color?: string, angle?: number];
const SOU_STICKS: Record<number, readonly Stick[]> = {
  2: [[C, 22, 28], [C, 58, 28]],
  3: [[C, 22, 28], [L, 58, 28], [R, 58, 28]],
  4: [[L, 22, 28], [R, 22, 28], [L, 58, 28], [R, 58, 28]],
  5: [[L, 21, 26], [R, 21, 26], [C, 40, 26, RED], [L, 59, 26], [R, 59, 26]],
  6: [[14, 22, 28], [C, 22, 28], [46, 22, 28], [14, 58, 28], [C, 58, 28], [46, 58, 28]],
  7: [[C, 14, 19, RED], [14, 40, 21], [C, 40, 21], [46, 40, 21], [14, 65, 21], [C, 65, 21], [46, 65, 21]],
  8: [
    [11, 22, 27], [49, 22, 27], [23.5, 22, 25, GREEN, 32], [36.5, 22, 25, GREEN, -32],
    [11, 58, 27], [49, 58, 27], [23.5, 58, 25, GREEN, -32], [36.5, 58, 25, GREEN, 32],
  ],
  9: [13, C, 47].flatMap((x) => [14, 40, 66].map((y): Stick => [x, y, 21, x === C ? RED : GREEN])),
};

function Sou({ n, red }: { n: number; red: boolean }): ReactElement {
  if (n === 1) {
    // 1索は小鳥
    return (
      <g>
        <path d="M14 66 C10 48 14 34 28 30 C27 18 38 12 45 19 L52 23 L45 26 C46 36 45 52 32 60 C26 64 20 66 14 66Z" fill={GREEN} />
        <path d="M18 60 C18 48 24 40 36 38 C36 50 30 58 18 60Z" fill={RED} />
        <path d="M14 66 L8 74 M17 66 L14 76 M28 62 L30 74 M35 58 L38 73" stroke={GREEN} strokeWidth={3} strokeLinecap="round" />
        <circle cx={40} cy={21} r={2.3} fill="#fff" />
      </g>
    );
  }
  return (
    <>
      {SOU_STICKS[n].map(([x, y, length, color = GREEN, angle = 0], i) => (
        <g key={i} transform={`translate(${x} ${y}) rotate(${angle})`} fill={red ? RED : color}>
          <rect x={-3.4} y={-length / 2} width={6.8} height={length / 2 - 0.8} rx={2.6} />
          <rect x={-3.4} y={0.8} width={6.8} height={length / 2 - 0.8} rx={2.6} />
        </g>
      ))}
    </>
  );
}

function Face({ kind, red }: { kind: Kind; red: boolean }): ReactElement {
  const n = numberOf(kind);
  switch (suitOf(kind)) {
    case 0:
      return (
        <g fontFamily={SERIF} fontWeight={700} textAnchor="middle">
          <text x={C} y={36} fontSize={32} fill={red ? RED : INK}>{KANJI[n - 1]}</text>
          <text x={C} y={71} fontSize={32} fill={RED}>萬</text>
        </g>
      );
    case 1:
      return <Pin n={n} red={red} />;
    case 2:
      return <Sou n={n} red={red} />;
    default:
      if (n === 5) return <rect x={13} y={17} width={34} height={46} rx={3} fill="none" stroke={BLUE} strokeWidth={4} />;
      return (
        <text
          x={C} y={57} fontSize={46} fontFamily={SERIF} fontWeight={700} textAnchor="middle"
          fill={n === 6 ? GREEN : n === 7 ? RED : INK}
        >
          {HONORS[n - 1]}
        </text>
      );
  }
}

interface TileProps {
  /** 省略すると裏向き */
  readonly tile?: TileId;
  readonly numbers?: boolean;
  readonly className?: string;
}

/** 大きさは親の CSS 変数 --tw(幅)で決まる */
export const Tile = memo(function Tile({ tile, numbers = false, className = '' }: TileProps) {
  if (tile === undefined) {
    return (
      <svg className={`tile ${className}`} viewBox="0 0 60 80" aria-hidden="true">
        <rect x={1} y={1} width={58} height={78} rx={7} fill="#c98a2b" stroke="#7c5212" strokeWidth={2} />
        <rect x={8} y={8} width={44} height={64} rx={4} fill="none" stroke="#e5b565" strokeWidth={2.5} />
      </svg>
    );
  }
  const kind = kindOf(tile);
  const red = isRed(tile);
  const corner = numbers && suitOf(kind) !== 3;
  return (
    <svg className={`tile ${className}`} viewBox="0 0 60 80" role="img" aria-label={tileName(tile)}>
      <rect x={1} y={1} width={58} height={78} rx={7} fill={red ? '#fff0ea' : '#fffdf5'} stroke="#8d8772" strokeWidth={2} />
      <g transform={corner ? 'translate(12.5 13.5) scale(0.78)' : undefined}>
        <Face kind={kind} red={red} />
      </g>
      {corner && (
        <text x={4} y={21} fontSize={22} fontWeight={800} fontFamily="system-ui,sans-serif" fill={red ? RED : INK}>
          {numberOf(kind)}
        </text>
      )}
    </svg>
  );
});
