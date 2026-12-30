// src/lib/card.ts — 선수별 티어와 주발 선택지. 순수 로직만.
import { tierRows, type Tier } from './tier.ts';
import type { Player } from './types.ts';

/** 종합 순위로 매긴 티어(순위 비율제). 숫자가 없는 선수는 빠진다. */
export function tierByNum(players: Player[]): Map<number, Tier> {
  const m = new Map<number, Tier>();
  for (const row of tierRows(players, 'ovr')) for (const p of row.players) m.set(p.num, row.tier);
  return m;
}

export const FOOT_OPTIONS = ['오른발', '왼발', '양발'] as const;
