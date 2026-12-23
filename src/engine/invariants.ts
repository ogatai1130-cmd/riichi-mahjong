/** 自動対局とテストで，1手ごとに状態の整合性を検査する． */
import { TILE_COUNT, type TileId } from '../core/tiles.ts';
import { DEALT, SEATS, type GameState } from './state.ts';

export function checkInvariants(g: GameState): void {
  const r = g.round;
  const fail = (message: string): never => {
    throw new Error(`整合性エラー: ${message} (seed=${g.seed.join()} 局=${g.roundIndex})`);
  };

  const total = r.scores.reduce((a, b) => a + b, 0) + r.deposits * 1000;
  if (total !== 100_000) fail(`点数と供託の合計が ${total}`);
  if (r.scores.some((s) => s % 100 !== 0)) fail(`点数が100の倍数でない: ${r.scores.join()}`);

  const tiles: TileId[] = [
    ...r.wall.live.slice(DEALT + r.drawCount),
    ...r.wall.rinshan.slice(r.kanCount),
    ...r.wall.doraIndicators,
    ...r.wall.uraIndicators,
    ...r.players.flatMap((p) => [
      ...p.hand,
      ...p.melds.flatMap((m) => m.tiles),
      ...p.river.filter((d) => d.calledBy === null).map((d) => d.tile), // 鳴かれた牌は副露の側で数える
    ]),
  ];
  if (tiles.length !== TILE_COUNT || new Set(tiles).size !== TILE_COUNT) fail(`牌の過不足や重複: ${tiles.length}枚`);

  for (const seat of SEATS) {
    const p = r.players[seat];
    const size = p.hand.length + p.melds.length * 3;
    const { phase } = r;
    const acting = (phase.type === 'turn' || phase.type === 'afterCall') && phase.seat === seat;
    // ツモ和了と九種九牌では，引いた牌を持ったまま局が終わる
    const allowed = acting ? [14] : phase.type === 'ended' ? [13, 14] : [13];
    if (!allowed.includes(size)) fail(`席${seat}の手牌が ${size} 枚相当`);
    if (p.riichi !== 'none' && p.melds.some((m) => m.type !== 'ankan')) fail(`席${seat}が鳴いた手でリーチ`);
  }
  if (r.doraCount + r.pendingDora > 5) fail('ドラ表示牌が多すぎる');

  if (g.standings) {
    const points = g.standings.reduce((a, s) => a + s.points, 0);
    if (Math.abs(points) > 1e-6) fail(`最終成績の合計が ${points}`);
  }
}
