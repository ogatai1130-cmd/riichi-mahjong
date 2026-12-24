import { useEffect, useMemo, useState } from 'react';
import { AGENTS, type AgentId } from '../ai/agents.ts';
import { GameSession } from '../app/session.ts';
import type { Seed } from '../core/random.ts';
import type { GameLength, GameState } from '../engine/state.ts';
import { Game } from './Game.tsx';
import { kyokuName } from './labels.ts';
import { loadMatch, storeMatch, type SavedMatch } from './saved-match.ts';
import { useSettings } from './settings.ts';
import { SettingsForm } from './SettingsForm.tsx';
import { Tile } from './Tile.tsx';

const newSeed = (): Seed => [...crypto.getRandomValues(new Uint32Array(4))] as unknown as Seed;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Match {
  readonly cpu: AgentId;
  readonly start: { readonly length: GameLength; readonly seed: Seed } | GameState;
}

export function App() {
  const [settings, updateSettings] = useSettings();
  const [match, setMatch] = useState<Match | null>(null);
  const [saved, setSaved] = useState<SavedMatch | null>(loadMatch);
  const [length, setLength] = useState<GameLength>('tonpu');

  if (match) {
    return (
      <MatchScreen
        match={match} settings={settings} updateSettings={updateSettings}
        onQuit={() => {
          setSaved(loadMatch());
          setMatch(null);
        }}
      />
    );
  }
  return (
    <main className="title">
      <h1>リーチ麻雀</h1>
      <div className="title-tiles" aria-hidden="true">
        {[108, 112, 116, 120, 124, 128, 132].map((t) => <Tile key={t} tile={t} />)}
      </div>
      {saved && (
        <div className="resume">
          <button className="primary start" onClick={() => setMatch({ cpu: saved.cpu, start: saved.game })}>続きから({kyokuName(saved.game.kyoku)})</button>
          <p className="note">下で新しい対局を始めると，この続きは消えます．</p>
        </div>
      )}
      <fieldset className="choice">
        <legend>対局の長さ</legend>
        {([['tonpu', '東風戦', '4局ほどの短い対局'], ['hanchan', '半荘戦', '8局ほどの標準的な対局']] as const).map(([value, label, note]) => (
          <label key={value} className={length === value ? 'on' : ''}>
            <input type="radio" name="length" checked={length === value} onChange={() => setLength(value)} />
            <b>{label}</b>
            <small>{note}</small>
          </label>
        ))}
      </fieldset>
      <fieldset className="choice">
        <legend>相手の CPU 3人の強さ</legend>
        {([['level1', 'レベル1', '鳴かずに攻める'], ['level2', 'レベル2', '守りと鳴きも使う']] as const).map(([value, label, note]) => (
          <label key={value} className={settings.cpu === value ? 'on' : ''}>
            <input type="radio" name="cpu" checked={settings.cpu === value} onChange={() => updateSettings({ cpu: value })} />
            <b>{label}</b>
            <small>{note}</small>
          </label>
        ))}
      </fieldset>
      <button className={saved ? 'start' : 'primary start'} onClick={() => setMatch({ cpu: settings.cpu, start: { length, seed: newSeed() } })}>{saved ? '新しく始める' : '対局を始める'}</button>
      <details>
        <summary>設定</summary>
        <SettingsForm settings={settings} update={updateSettings} />
      </details>
      <p className="note"><a href="licenses.txt" target="_blank" rel="noreferrer">使用しているソフトウェアのライセンス</a></p>
    </main>
  );
}

function MatchScreen({ match, settings, updateSettings, onQuit }: {
  match: Match;
  settings: ReturnType<typeof useSettings>[0];
  updateSettings: ReturnType<typeof useSettings>[1];
  onQuit: () => void;
}) {
  // 開発時の StrictMode は useEffect を2回動かすので，対局はその中で作り直す
  const [session, setSession] = useState<GameSession | null>(null);
  const options = useMemo(() => {
    const cpu = AGENTS[match.cpu];
    return {
      start: match.start, opponents: [cpu, cpu, cpu] as const, wait,
      onSave: (data: string | null) => storeMatch(match.cpu, data),
    };
  }, [match]);
  useEffect(() => {
    const s = new GameSession(options);
    setSession(s);
    void s.run();
    return () => s.stop();
  }, [options]);

  useEffect(() => {
    if (session) session.speed = settings.speed;
  }, [session, settings.speed]);

  return session && <Game session={session} settings={settings} updateSettings={updateSettings} onQuit={onQuit} />;
}
