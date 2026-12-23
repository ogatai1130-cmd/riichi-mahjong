/** 合法手の一覧から操作ボタンを作る．ここではルールを判断しない． */
import { useEffect, useState } from 'react';
import { kindOf, type TileId } from '../core/tiles.ts';
import type { Action, PlayerView } from '../engine/public.ts';
import { tileName } from './labels.ts';
import { Tile } from './Tile.tsx';

type Group = 'chi' | 'pon' | 'kan';
const GROUP_LABEL: Record<Group, string> = { chi: 'チー', pon: 'ポン', kan: 'カン' };
const groupOf = (a: Action): Group | null =>
  a.type === 'chi' || a.type === 'pon' ? a.type : a.type === 'ankan' || a.type === 'kakan' || a.type === 'daiminkan' ? 'kan' : null;

export function ActionBar({ legal, view, numbers, riichiMode, selected, setRiichiMode, skipCalls, setSkipCalls, onAct }: {
  legal: readonly Action[];
  view: PlayerView;
  numbers: boolean;
  riichiMode: boolean;
  selected: TileId | null;
  setRiichiMode: (on: boolean) => void;
  skipCalls: boolean;
  setSkipCalls: (on: boolean) => void;
  onAct: (action: Action) => void;
}) {
  const [open, setOpen] = useState<Group | null>(null);
  useEffect(() => setOpen(null), [legal]);

  const single = (type: Action['type'], label: string, className = '') => {
    const action = legal.find((a) => a.type === type);
    return action && <button key={type} className={className} onClick={() => onAct(action)}>{label}</button>;
  };

  if (riichiMode) {
    return (
      <div className="actions">
        <p>{selected === null ? 'リーチで捨てる牌を選んでください' : 'もう一度タップでリーチします'}</p>
        <button onClick={() => setRiichiMode(false)}>やめる</button>
      </div>
    );
  }

  const options = open === null ? [] : legal.filter((a) => groupOf(a) === open);
  if (options.length > 0) {
    return (
      <div className="actions">
        {options.map((a, i) => (
          <button key={i} className="tiles-button" onClick={() => onAct(a)} aria-label={`${GROUP_LABEL[open!]} ${tilesOf(a, view).map(tileName).join(' ')}`}>
            {tilesOf(a, view).map((t) => <Tile key={t} tile={t} numbers={numbers} />)}
          </button>
        ))}
        <button onClick={() => setOpen(null)}>戻る</button>
      </div>
    );
  }

  const group = (g: Group) => {
    const found = legal.filter((a) => groupOf(a) === g);
    if (found.length === 0) return null;
    return <button key={g} onClick={() => (found.length === 1 ? onAct(found[0]) : setOpen(g))}>{GROUP_LABEL[g]}</button>;
  };

  const buttons = [
    single('pass', '見送る'), group('chi'), group('pon'), group('kan'),
    single('nineTerminals', '九種九牌で流局'),
    legal.some((a) => a.type === 'riichi') && <button key="riichi" className="accent" onClick={() => setRiichiMode(true)}>リーチ</button>,
    single('ron', 'ロン', 'win'), single('tsumo', 'ツモ', 'win'),
  ].filter(Boolean);

  const myTurn = legal.some((a) => a.type === 'discard');
  return (
    <div className="actions">
      {buttons.length > 0 ? buttons : (
        <p>{selected !== null ? 'もう一度タップで捨てます' : myTurn ? '捨てる牌を選んでください' : ''}</p>
      )}
      {!legal.some((a) => a.type === 'pass') && buttons.length < 3 && (
        <button className={`skip ${skipCalls ? 'on' : ''}`} aria-pressed={skipCalls} onClick={() => setSkipCalls(!skipCalls)}>
          鳴きなし{skipCalls ? ' ✓' : ''}
        </button>
      )}
    </div>
  );
}

/** 選択肢に表示する牌 */
function tilesOf(a: Action, view: PlayerView): TileId[] {
  if (a.type === 'chi' || a.type === 'pon') return [...a.tiles];
  if (a.type === 'ankan') return view.own.hand.filter((t) => kindOf(t) === a.kind);
  if (a.type === 'kakan') return [a.tile];
  return [];
}
