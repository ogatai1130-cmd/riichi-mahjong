/** 卓の中央: 4人の河，相手の手牌と副露，点数． */
import type { Announcement } from '../app/session.ts';
import { doraFromIndicator, kindOf, type Kind } from '../core/tiles.ts';
import type { Discard, PlayerView, PublicPlayer, TableMeld } from '../engine/public.ts';
import { kyokuName, playerName, positionOf, signed, WINDS } from './labels.ts';
import { Tile } from './Tile.tsx';

const POSITIONS = ['self', 'right', 'across', 'left'] as const;

export function Board({ view, announcements, numbers, frames }: {
  view: PlayerView; announcements: readonly Announcement[]; numbers: boolean; frames: boolean;
}) {
  const { phase } = view;
  const active = phase.type === 'turn' || phase.type === 'afterCall' ? phase.seat : null;
  const target = phase.type === 'reaction' && phase.cause === 'discard' ? phase.tile : null;
  return (
    <section className="board" aria-label="卓">
      {view.players.map((p) => {
        const position = POSITIONS[positionOf(p.seat)];
        return (
          <div key={p.seat}>
            {frames && <div className={`river-frame at-${position}`} aria-hidden="true">{position === 'self' && p.river.length === 0 && <span>あなたの捨て牌</span>}</div>}
            <River river={p.river} position={position} target={target} numbers={numbers} name={playerName(p.seat)} />
            {position !== 'self' && (
              <div className={`opponent at-${position}`}>
                <div className="backs">{Array.from({ length: p.handCount }, (_, i) => <Tile key={i} />)}</div>
                {p.melds.map((m, i) => <Meld key={i} meld={m} numbers={numbers} />)}
              </div>
            )}
          </div>
        );
      })}
      <div className="center">
        {view.players.map((p) => <Score key={p.seat} player={p} view={view} active={active === p.seat} />)}
        <div className="round">
          <b>{kyokuName(view.kyoku)}</b>
          <span>残り{view.wallRemaining}</span>
        </div>
      </div>
      {announcements.map((a) => (
        <div key={a.id} className={`voice at-${POSITIONS[positionOf(a.seat)]}`} role="status">{a.text}</div>
      ))}
    </section>
  );
}

function Score({ player: p, view, active }: { player: PublicPlayer; view: PlayerView; active: boolean }) {
  return (
    <div className={`score at-${POSITIONS[positionOf(p.seat)]} ${active ? 'active' : ''}`}>
      <span className={p.seat === view.dealer ? 'wind dealer' : 'wind'}>{WINDS[p.wind]}</span>
      <span className="points">{p.score < 0 ? signed(p.score) : p.score}</span>
      {p.riichi !== 'none' && <i className="stick" aria-label="リーチ中" />}
    </div>
  );
}

/** 6枚ずつ2段に並べ，残りは3段目に続ける */
function River({ river, position, target, numbers, name }: {
  river: readonly Discard[]; position: string; target: number | null; numbers: boolean; name: string;
}) {
  const rows = [river.slice(0, 6), river.slice(6, 12), river.slice(12)];
  return (
    <div className={`river at-${position}`} role="group" aria-label={`${name}の捨て牌`}>
      {rows.map((row, i) => (
        <div key={i} className="river-row">
          {row.map((d) => (
            <span
              key={d.tile}
              className={['slot', d.riichi && 'sideways', d.calledBy !== null && 'called', d.tile === target && 'target'].filter(Boolean).join(' ')}
            >
              <Tile tile={d.tile} numbers={numbers} />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** 鳴いた牌は左端に横向きで置く．暗槓は両端を裏にする */
export function Meld({ meld, numbers }: { meld: TableMeld; numbers: boolean }) {
  const { type, tiles, calledTile } = meld;
  const sorted = [...tiles].sort((a, b) => a - b);
  const own = sorted.filter((t) => t !== calledTile);
  const row = calledTile === null ? own : [calledTile, ...own];
  return (
    <span className="meld">
      {row.map((t, i) =>
        type === 'ankan' && (i === 0 || i === 3)
          ? <span key={t} className="slot"><Tile /></span>
          : <span key={t} className={t === calledTile ? 'slot sideways' : 'slot'}><Tile tile={t} numbers={numbers} /></span>,
      )}
    </span>
  );
}

export const doraKinds = (view: PlayerView): Kind[] => view.doraIndicators.map((t) => doraFromIndicator(kindOf(t)));
