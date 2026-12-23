import { useEffect, useMemo, useState } from 'react';
import { AGENTS, type AgentId } from '../ai/agents.ts';
import { GameSession } from '../app/session.ts';
import type { Seed } from '../core/random.ts';
import type { GameLength } from '../engine/state.ts';
import { Game } from './Game.tsx';
import { useSettings } from './settings.ts';
import { SettingsForm } from './SettingsForm.tsx';
import { Tile } from './Tile.tsx';

const newSeed = (): Seed => [...crypto.getRandomValues(new Uint32Array(4))] as unknown as Seed;
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

interface Match {
  readonly cpu: AgentId;
  readonly length: GameLength;
  readonly seed: Seed;
}

export function App() {
  const [settings, updateSettings] = useSettings();
  const [match, setMatch] = useState<Match | null>(null);
  const [length, setLength] = useState<GameLength>('tonpu');

  if (match) {
    return (
      <MatchScreen key={match.seed.join()} match={match} settings={settings} updateSettings={updateSettings} onQuit={() => setMatch(null)} />
    );
  }
  return (
    <main className="title">
      <h1>リーチ麻雀</h1>
      <div className="title-tiles" aria-hidden="true">
        {[108, 112, 116, 120, 124, 128, 132].map((t) => <Tile key={t} tile={t} />)}
      </div>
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
      <button className="primary start" onClick={() => setMatch({ cpu: settings.cpu, length, seed: newSeed() })}>対局を始める</button>
      <details>
        <summary>設定</summary>
        <SettingsForm settings={settings} update={updateSettings} />
      </details>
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
    return { length: match.length, seed: match.seed, opponents: [cpu, cpu, cpu] as const, wait };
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
