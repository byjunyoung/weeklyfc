// src/lib/adminTodo.ts — 관리자 할 일(2026-12-31). 저장된 데이터에서 빈 곳만 찾는다. 순수 함수.
import { isVideoUrl } from './matches.ts';
import { ovr } from './stats.ts';
import type { Data, Match, Plan } from './types.ts';

export type TodoItem = { label: string; to: string };
export type Todo = { key: string; title: string; unit: '명' | '경기'; items: TodoItem[] };

/** 다가오는 경기 가운데 가장 가까운 것(오늘 포함). */
export const nextMatch = (matches: Match[], today: string): Match | null =>
  matches.filter((m) => m.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0] ?? null;

/** 캘린더의 다음 일정. 같은 날이나 더 이른 경기가 이미 저장돼 있으면 그 경기가 먼저라 null. */
export const nextPlan = (data: Pick<Data, 'matches' | 'schedule'>, today: string): Plan | null => {
  const p = (data.schedule ?? []).filter((x) => x.date >= today && !data.matches.some((m) => m.date === x.date)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const m = nextMatch(data.matches, today);
  return p && !(m && m.date <= p.date) ? p : null;
};

const md = (d: string, year: number): string => { const [y, m, dd] = d.split('-').map(Number); return y === year ? `${m}/${dd}` : `${String(y).slice(2)}/${m}/${dd}`; };

type Ctx = { past: Match[]; players: Data['players']; phones: Set<number> | null; at: (m: Match) => TodoItem };
/** 규칙 하나가 홈의 한 줄. 새로 챙길 것이 생기면 여기에 더한다. */
const RULES: { key: string; title: string; unit: Todo['unit']; find: (x: Ctx) => TodoItem[] }[] = [
  { key: 'video', title: '영상 없음', unit: '경기', find: ({ past, at }) => past.filter((m) => !isVideoUrl(m.video)).map(at) },
  { key: 'score', title: '스코어 없음', unit: '경기', find: ({ past, at }) => past.filter((m) => m.opponent && (m.scoreUs == null || m.scoreThem == null)).map(at) },
  { key: 'lineup', title: '명단 없음', unit: '경기', find: ({ past, at }) => past.filter((m) => m.lineup.every((t) => t.members.length === 0)).map((m) => ({ ...at(m), to: `/matches/new/?edit=${m.id}` })) },
  { key: 'place', title: '능력치 배치 전', unit: '명', find: ({ players }) => players.filter((p) => ovr(p) <= 0).map((p) => ({ label: p.name, to: `/squad/place/?num=${p.num}` })) },
  // 전화번호를 못 읽었으면 묻지 않는다
  { key: 'phone', title: '전화번호 없음', unit: '명', find: ({ players, phones }) => (phones ? players.filter((p) => !phones.has(p.num)).map((p) => ({ label: p.name, to: `/squad/${p.num}/` })) : []) },
];

const RECENT = 30;   // 경기는 최근 30일만 챙긴다. 더 지난 빈칸은 채울 수 없는 경우가 많아 계속 떠 있기만 한다

/** 치른 경기와 선수 명단에서 빠진 것. 없는 항목은 내지 않는다. */
export function todos(data: Pick<Data, 'matches' | 'players'>, today: string, phones: Set<number> | null): Todo[] {
  const year = Number(today.slice(0, 4));
  const at = (m: Match): TodoItem => ({ label: md(m.date, year), to: `/matches/scenes/?id=${m.id}` });
  const ctx: Ctx = { past: data.matches.filter((m) => m.date < today && Date.parse(today) - Date.parse(m.date) <= RECENT * 864e5), players: data.players, phones, at };
  return RULES.map((r) => ({ key: r.key, title: r.title, unit: r.unit, items: r.find(ctx) })).filter((t) => t.items.length > 0);
}
