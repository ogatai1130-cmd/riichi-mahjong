import { useEffect, useState, useSyncExternalStore } from 'react';
import { hintFor, type HandHint } from '../app/hints.ts';
import type { GameSession } from '../app/session.ts';
import { isRed, kindOf, type TileId } from '../core/tiles.ts';
import type { Action, PlayerView } from '../engine/public.ts';
import { ActionBar } from './ActionBar.tsx';
import { Board, doraKinds, Meld } from './Board.tsx';
import { kindName, tileName } from './labels.ts';
import { RoundResultSheet, StandingsSheet } from './Result.tsx';
import type { Settings } from './settings.ts';
import { SettingsForm } from './SettingsForm.tsx';
import { Tile } from './Tile.tsx';

export function Game({ session, settings, updateSettings, onQuit }: {
  session: GameSession;
  settings: Settings;
  updateSettings: (change: Partial<Settings>) => void;
  onQuit: () => void;
}) {
  const { view, legal, roundOver, finished, announcements, error } = useSyncExternalStore(session.subscribe, session.getSnapshot);
  const [menu, setMenu] = useState(false);
  const [skipCalls, setSkipCalls] = useState(false);
  const [seenResult, setSeenResult] = useState<unknown>(null);

  useEffect(() => {
    session.skipCalls = skipCalls;
  }, [session, skipCalls]);

  const result = view.phase.type === 'ended' ? view.phase.result : null;
  const canStop = legal.some((a) => a.type === 'finishGame');
  const showResult = result !== null && seenResult !== result && (roundOver || canStop || finished);

  return (
    <main className="game">
      <header>
        <div className="table-info">
          <span><b>{view.honba}</b>本場</span>
          <span>供託<b>{view.deposits}</b></span>
        </div>
        <div className="dora" aria-label="ドラ表示牌">
          <span>ドラ表示</span>
          {view.doraIndicators.map((t) => <Tile key={t} tile={t} numbers={settings.numbers} />)}
        </div>
        <button className="menu-button" onClick={() => setMenu(true)} aria-label="メニュー">≡</button>
      </header>

      <Board view={view} announcements={announcements} numbers={settings.numbers} frames={settings.frames} />
      <OwnArea
        view={view} legal={legal} settings={settings} skipCalls={skipCalls} setSkipCalls={setSkipCalls}
        onAct={(a) => session.act(a)}
      />

      {showResult && (
        <RoundResultSheet view={view} result={result} numbers={settings.numbers}>
          {canStop ? (
            <>
              <button className="primary" onClick={() => { setSeenResult(result); session.act({ type: 'finishGame' }); }}>1位で終了する(あがり止め)</button>
              <button onClick={() => session.act({ type: 'continueGame' })}>もう1局続ける</button>
            </>
          ) : (
            <button className="primary" onClick={() => { setSeenResult(result); session.next(); }}>{finished ? '最終結果へ' : '次へ'}</button>
          )}
        </RoundResultSheet>
      )}
      {finished && !showResult && view.standings && <StandingsSheet standings={view.standings} onClose={onQuit} />}
      {menu && (
        <div className="sheet-back" onClick={() => setMenu(false)}>
          <div className="sheet" role="dialog" aria-label="メニュー" onClick={(e) => e.stopPropagation()}>
            <h2>設定</h2>
            <SettingsForm settings={settings} update={updateSettings} />
            <div className="buttons">
              <button className="primary" onClick={() => setMenu(false)}>対局に戻る</button>
              <button className="danger" onClick={onQuit}>対局をやめてタイトルへ(記録は残りません)</button>
            </div>
          </div>
        </div>
      )}
      {error && (
        <div className="sheet-back">
          <div className="sheet" role="alertdialog" aria-label="エラー">
            <h2>対局を続けられなくなりました</h2>
            <p>アプリの不具合です．次の内容を控えて知らせてください．</p>
            <p className="mono">{error}</p>
            <div className="buttons"><button className="primary" onClick={onQuit}>タイトルへ戻る</button></div>
          </div>
        </div>
      )}
    </main>
  );
}

function OwnArea({ view, legal, settings, skipCalls, setSkipCalls, onAct }: {
  view: PlayerView;
  legal: readonly Action[];
  settings: Settings;
  skipCalls: boolean;
  setSkipCalls: (on: boolean) => void;
  onAct: (action: Action) => void;
}) {
  const [selected, setSelected] = useState<TileId | null>(null);
  const [riichiMode, setRiichiMode] = useState(false);
  // 選べる行動が変わったら，前の選択を持ち越さない
  useEffect(() => {
    setSelected(null);
    setRiichiMode(false);
  }, [legal]);

  const { hand, drawn, furiten } = view.own;
  const type = riichiMode ? 'riichi' : 'discard';
  const playable = new Map(legal.filter((a) => a.type === type).map((a) => [(a as { tile: TileId }).tile, a]));
  const me = view.players[view.seat];
  const doras = doraKinds(view);

  const tap = (tile: TileId) => {
    const action = playable.get(tile);
    if (!action) return;
    if (selected === tile || settings.oneTap) onAct(action);
    else setSelected(tile);
  };

  const sorted = hand.filter((t) => t !== drawn).sort((a, b) => a - b);
  const tiles = drawn === null ? sorted : [...sorted, drawn];
  const hint = settings.hints && view.phase.type !== 'ended' ? hintFor(view, selected) : null;

  return (
    <section className="own" aria-label="自分の手牌">
      <div className="hint">
        {me.riichi !== 'none' && <span className="badge riichi">リーチ中</span>}
        {furiten && <span className="badge furiten">フリテン</span>}
        {hint && <Hint hint={hint} selected={selected} />}
      </div>
      <div className="own-melds">{me.melds.map((m, i) => <Meld key={i} meld={m} numbers={settings.numbers} />)}</div>
      <ActionBar
        legal={legal} view={view} numbers={settings.numbers} riichiMode={riichiMode} selected={selected}
        setRiichiMode={(on) => { setSelected(null); setRiichiMode(on); }}
        skipCalls={skipCalls} setSkipCalls={setSkipCalls} onAct={onAct}
      />
      <div className="hand" style={{ '--n': Math.max(tiles.length, 11) } as React.CSSProperties}>
        {tiles.map((t) => (
          <button
            key={t}
            className={['hand-tile', t === drawn && 'drawn', t === selected && 'selected', playable.size > 0 && !playable.has(t) && 'dim',
              (doras.includes(kindOf(t)) || isRed(t)) && 'dora-tile'].filter(Boolean).join(' ')}
            aria-label={tileName(t)}
            aria-pressed={t === selected}
            aria-disabled={!playable.has(t)}
            onClick={() => tap(t)}
          >
            <Tile tile={t} numbers={settings.numbers} />
          </button>
        ))}
      </div>
    </section>
  );
}

function Hint({ hint, selected }: { hint: HandHint; selected: TileId | null }) {
  const prefix = selected === null ? '' : '捨てると ';
  if (hint.shanten > 0) return <span>{prefix}{hint.shanten}向聴</span>;
  if (hint.waits.length === 0) return <span>{prefix}待ち牌なし</span>;
  return (
    <span>
      {prefix}テンパイ 待ち {hint.waits.map((w) => `${kindName(w.kind)}(${w.left})`).join(' ')}
    </span>
  );
}
