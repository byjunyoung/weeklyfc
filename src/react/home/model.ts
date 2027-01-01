// src/react/home/model.ts — 홈 계산. 화면(HomeApp)과 떨어뜨려 단위 테스트한다.
import { rotationFor, upcomingRows } from '../../lib/rotation.ts';
import type { Data, Match, RotationRow } from '../../lib/types.ts';

/** 다음 달. 12월 다음은 다음 해 1월. */
export const nextMonthOf = (y: number, mo: number): { y: number; mo: number } => (mo >= 12 ? { y: y + 1, mo: 1 } : { y, mo: mo + 1 });

/** 이번 달과 다음 달 봉사 당번. 저장된 값이 있으면 그 값이 먼저다. */
export function dutyMonths(data: Pick<Data, 'players' | 'rotation'>, now: Date): RotationRow[] {
  const y = now.getFullYear(), mo = now.getMonth() + 1, n = nextMonthOf(y, mo);
  return [rotationFor(data.players, data.rotation, y, mo, now), rotationFor(data.players, data.rotation, n.y, n.mo, now)];
}

/** 이번 달부터 한 해 안에 내가 맡는 첫 봉사 달. 없으면 null. */
export function myDuty(data: Pick<Data, 'players' | 'rotation'>, name: string, now: Date): RotationRow | null {
  return upcomingRows(data.players, data.rotation, now, 12).find((r) => !r.done && (r.p1 === name || r.p2 === name)) ?? null;
}

/** 이 선수가 라인업에 든 경기. 순서는 받은 그대로다. */
export const playedBy = <T extends Pick<Match, 'lineup'>>(matches: T[], num: number): T[] => matches.filter((m) => m.lineup.some((t) => t.members.some((x) => x.num === num)));

/** 그해 열두 달의 경기 수와 내가 뛴 수. 라인업이 없는 경기는 세지 않는다. */
export function monthly(matches: Pick<Match, 'date' | 'lineup'>[], num: number, year: number): { month: number; count: number; total: number }[] {
  const list = matches.filter((m) => m.lineup.length > 0 && Number(m.date.slice(0, 4)) === year);
  return Array.from({ length: 12 }, (_, i) => {
    const inMonth = list.filter((m) => Number(m.date.slice(5, 7)) === i + 1);
    return { month: i + 1, count: playedBy(inMonth, num).length, total: inMonth.length };
  });
}

export type Attendance = { year: number; total: number; rows: { num: number; name: string; count: number; rank: number }[] };
/** 가장 최근 경기가 열린 해의 참가 횟수, 많은 순(같으면 같은 등수). 새해 첫 경기 전에는 지난해가 보인다. */
export function attendance(matches: Pick<Match, 'date' | 'lineup'>[], players: { num: number; name: string }[]): Attendance | null {
  const year = Math.max(0, ...matches.map((m) => Number(m.date.slice(0, 4))));
  const list = matches.filter((m) => Number(m.date.slice(0, 4)) === year && m.lineup.length > 0);
  if (list.length === 0) return null;
  const count = new Map<number, number>();
  for (const m of list) for (const n of new Set(m.lineup.flatMap((t) => t.members.map((x) => x.num)))) if (n != null) count.set(n, (count.get(n) ?? 0) + 1);
  const rows = players.filter((p) => count.has(p.num)).map((p) => ({ num: p.num, name: p.name, count: count.get(p.num)! }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'ko'));
  return { year, total: list.length, rows: rows.map((r) => ({ ...r, rank: rows.findIndex((x) => x.count === r.count) + 1 })) };
}
