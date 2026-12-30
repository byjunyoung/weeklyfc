// src/lib/adminTodo.ts — 관리자 할 일(2026-12-31). 저장된 데이터에서 빈 곳만 찾는다. 순수 함수.
import { isVideoUrl } from './matches.ts';
import { ovr } from './stats.ts';
import type { Data, Match } from './types.ts';

export type TodoItem = { label: string; to: string };
export type Todo = { key: 'video' | 'score' | 'lineup' | 'place' | 'phone'; title: string; items: TodoItem[] };

/** 다가오는 경기 가운데 가장 가까운 것(오늘 포함). */
export const nextMatch = (matches: Match[], today: string): Match | null =>
  matches.filter((m) => m.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

const md = (d: string, year: number): string => { const [y, m, dd] = d.split('-').map(Number); return y === year ? `${m}/${dd}` : `${String(y).slice(2)}/${m}/${dd}`; };

/** 치른 경기의 빠진 것과 선수 명단의 빠진 것. 없는 항목은 내지 않는다. phones 를 못 읽었으면 전화는 묻지 않는다. */
export function todos(data: Pick<Data, 'matches' | 'players'>, today: string, phones: Set<number> | null): Todo[] {
  const year = Number(today.slice(0, 4)), past = data.matches.filter((m) => m.date < today);
  const at = (m: Match): TodoItem => ({ label: md(m.date, year), to: `/matches/scenes/?id=${m.id}` });
  const list: Todo[] = [
    { key: 'video', title: '영상 없음', items: past.filter((m) => !isVideoUrl(m.video)).map(at) },
    { key: 'score', title: '스코어 없음', items: past.filter((m) => m.opponent && (m.scoreUs == null || m.scoreThem == null)).map(at) },
    { key: 'lineup', title: '명단 없음', items: past.filter((m) => m.lineup.every((t) => t.members.length === 0)).map((m) => ({ ...at(m), to: `/matches/new/?edit=${m.id}` })) },
    { key: 'place', title: '능력치 배치 전', items: data.players.filter((p) => ovr(p) <= 0).map((p) => ({ label: p.name, to: `/squad/place/?num=${p.num}` })) },
    { key: 'phone', title: '전화번호 없음', items: phones ? data.players.filter((p) => !phones.has(p.num)).map((p) => ({ label: p.name, to: `/squad/${p.num}/` })) : [] },
  ];
  return list.filter((t) => t.items.length > 0);
}
