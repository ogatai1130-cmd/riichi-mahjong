import { useState } from 'react';
import { isAgentId, type AgentId } from '../ai/agents.ts';
import type { Speed } from '../app/session.ts';

export interface Settings {
  /** 相手の CPU の強さ．次の対局から反映する */
  readonly cpu: AgentId;
  /** 1回のタップで捨てる(初期値は2回) */
  readonly oneTap: boolean;
  /** 牌の隅に数字を添える */
  readonly numbers: boolean;
  /** 向聴数と待ちを表示する */
  readonly hints: boolean;
  /** 捨て牌を置く場所に白い枠を付ける */
  readonly frames: boolean;
  readonly speed: Speed;
}

const KEY = 'riichi.settings';
const DEFAULTS: Settings = { cpu: 'level1', oneTap: false, numbers: true, hints: true, frames: true, speed: 'normal' };

function load(): Settings {
  try {
    const saved = { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Settings>) };
    return isAgentId(saved.cpu) ? saved : { ...saved, cpu: DEFAULTS.cpu };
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
