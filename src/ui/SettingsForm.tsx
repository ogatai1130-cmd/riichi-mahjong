import type { Settings } from './settings.ts';

export function SettingsForm({ settings, update }: { settings: Settings; update: (change: Partial<Settings>) => void }) {
  const toggle = (key: 'oneTap' | 'numbers' | 'hints' | 'frames', label: string) => (
    <label className="toggle">
      <span>{label}</span>
      <input type="checkbox" checked={settings[key]} onChange={(e) => update({ [key]: e.target.checked })} />
    </label>
  );
  return (
    <div className="settings">
      {toggle('hints', '向聴数と待ちを表示する')}
      {toggle('numbers', '牌の隅に数字を添える')}
      {toggle('frames', '捨て牌を置く場所に白い枠を付ける')}
      {toggle('oneTap', '1回のタップで捨てる')}
      <label className="toggle">
        <span>進行を速くする</span>
        <input type="checkbox" checked={settings.speed === 'fast'} onChange={(e) => update({ speed: e.target.checked ? 'fast' : 'normal' })} />
      </label>
    </div>
  );
}
