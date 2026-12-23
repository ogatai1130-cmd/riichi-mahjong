import { useState } from 'react';
import type { Speed } from '../app/session.ts';

export interface Settings {
  /** 1回のタップで捨てる(初期値は2回) */
  readonly oneTap: boolean;
  /** 牌の隅に数字を添える */
  readonly numbers: boolean;
  /** 向聴数と待ちを表示する */
  readonly hints: boolean;
  readonly speed: Speed;
}

const KEY = 'riichi.settings';
const DEFAULTS: Settings = { oneTap: false, numbers: true, hints: true, speed: 'normal' };

function load(): Settings {
  try {
    return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULTS; // 保存領域が使えない，または内容が壊れている
  }
}

export function useSettings(): [Settings, (change: Partial<Settings>) => void] {
  const [settings, setSettings] = useState(load);
  const update = (change: Partial<Settings>) => {
    const next = { ...settings, ...change };
    setSettings(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 保存できなくても，今回の対局では有効
    }
  };
  return [settings, update];
}
