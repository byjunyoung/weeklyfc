import type { Match, Player } from './types.ts';
// 장면 노트(2026-12-30) — 메모를 시간과 글로 나누고, 영상의 어느 구간을 틀지 정한다. 화면을 모르는 순수 모듈이다.
// 글은 원문 그대로 둔다. 떼는 것은 줄 앞의 시간과 목록 기호뿐이다.
export const MARKS = ['잘한 점', '아쉬운 점', '질문', '참고'] as const;
export type Tag = '공격' | '수비' | '패스' | '';   // 화면에서는 안 쓴다(2026-12-30). 저장된 값은 그대로 싣는다
export type Mark = (typeof MARKS)[number] | '';
/** 주소에 싣는 이름. 받은 피드백을 한 유형만 볼 때 쓴다. */
const MARK_KEY: Record<(typeof MARKS)[number], string> = { '잘한 점': 'good', '아쉬운 점': 'bad', '질문': 'ask', '참고': 'ref' };
export const gotUrl = (m: Mark = ''): string => `/matches/?mine=1${m ? `&type=${MARK_KEY[m]}` : ''}`;
export const markOf = (key: string | null): Mark => MARKS.find((m) => MARK_KEY[m] === key) ?? '';
/** 누가 보나: 팀원 모두, 태그한 사람만, 나만. */
export type Scope = 'all' | 'only' | 'me';
export type Scene = { id: number; start: number | null; end: number | null; body: string; tag: Tag; mark: Mark; by: string; mine: boolean; scope: Scope; who: { num: number; name: string }[]; likes: number; liked: boolean; canLike: boolean; replies: Reply[];
  /** 내가 읽은 횟수. 받은 피드백이 아니면 null. */
  myReads: number | null;
  /** 받은 사람별 읽은 횟수. 내가 쓴 피드백에만 온다. */
  reads: { num: number; name: string; n: number }[] };
/** 0 → 안 읽음, 1~3 → 그 수, 그 위는 3+. */
export const readLabel = (n: number): string => (n <= 0 ? '안 읽음' : `읽음 ${n > 3 ? '3+' : n}`);
/** 목록에 쓰는 짧은 읽음 표시. 받은 사람이 여럿이면 읽은 사람 수만. */
export function readNote(s: Pick<Scene, 'myReads' | 'reads'>): string {
  if (s.myReads != null) return readLabel(s.myReads);
  if (s.reads.length === 1) return readLabel(s.reads[0].n);
  return s.reads.length ? `읽음 ${s.reads.filter((r) => r.n > 0).length}/${s.reads.length}명` : '';
}
/** 피드백에 달린 댓글. 등록한 순서 그대로 한 줄기다. */
export type Reply = { id: number; by: string; jersey: number; pos: Player['pos']; body: string; date: string; time: string; mine: boolean };
export type Draft = { start: number | null; end: number | null; body: string; mark?: Mark; who?: number[]; scope?: Scope };
/** 누구에게 보이는지 한마디로. 전체 공개이고 태그도 없으면 빈 글자. */
export const scopeNote = (s: Pick<Scene, 'scope'> & { who: { name: string }[] }): string => {
  const names = s.who.map((w) => w.name).join(', ');
  return s.scope === 'me' ? '나만 보기' : s.scope === 'only' ? `${names || '관리자'}에게만` : names && `${names} 태그`;
};
/** 그 경기 명단에 있는 번호. */
export const playedIn = (m: Pick<Match, 'lineup'>): Set<number | null> => new Set(m.lineup.flatMap((t) => t.members.map((x) => x.num)));
export const LEAD = 3;      // 장면 몇 초 전부터 트나
export const LENGTH = 15;   // 끝 시간이 없을 때 시작 뒤로 몇 초까지
export const BODY_MAX = 1000;
export const REPLY_MAX = 300;
const TITLE_MAX = 40;

const CLOCK = String.raw`(?:\d{1,2}:)?\d{1,3}:\d{2}(?!\d)`;
const KO = String.raw`(?:\d{1,2}\s*시간\s*)?\d{1,3}\s*분(?:\s*\d{1,2}\s*초)?`;
const T = `(?:${CLOCK}|${KO})`;
const HEAD = new RegExp(String.raw`^[\s\-*•·☆★※✓▶]*(?:\d{1,3}[.)]\s+)?[\[(<]?\s*(${T})\s*(?:[-~–—]\s*(${T}))?\s*[\])>]?\s*(?:부터|쯤|경)?\s*[:\-–—,.|]*\s*(.*)$`);
const PARTICLE = /^(?:을|를|은|는|이|가|에|의|과|와|까지)/;
const LINK = /https?:\/\/(?:www\.|m\.)?(?:youtube\.com|youtu\.be)\/\S*?[?&#](?:t|start)=(\d+h)?(\d+m)?(\d+)?s?\S*/i;

/** '1:03:12' · '03:12' · '3분 12초' → 초. 못 읽으면 null. */
export function parseTime(v: string): number | null {
  const s = v.trim();
  if (new RegExp(`^${CLOCK}$`).test(s)) {
    const p = s.split(':').map(Number);
    if (p[p.length - 1] > 59 || (p.length === 3 && p[1] > 59)) return null;
    return p.reduce((a, x) => a * 60 + x, 0);
  }
  const m = s.match(/^(?:(\d{1,2})\s*시간\s*)?(\d{1,3})\s*분(?:\s*(\d{1,2})\s*초)?$/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3] ?? 0) : null;
}
/** 영상 길이를 넘는 시간이면 알려 줄 말. 길이를 모르면(0) 막지 않는다. */
export const overLength = (at: number | null, length: number): string => (at != null && length > 0 && at > length ? `영상 길이(${formatTime(length)})를 넘는 시간입니다` : '');
export function formatTime(s: number): string {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  const two = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(x)}` : `${two(m)}:${two(x)}`;
}

/** 보다가 누르면 장면은 이미 지나갔다. 보던 곳에서 조금 앞을 시작으로 삼는다. 아직 안 틀었으면 null. */
export const BACK = 5;
export const momentOf = (now: number): number | null => (now >= 1 ? Math.max(0, Math.floor(now) - BACK) : null);
/** 글을 시간과 나머지로 나눈다. '3분' 처럼 길이로도 읽히는 것은 두고, 초까지 적은 것만 시간으로 본다. 이어 붙이면 원문 그대로다. */
export function timeParts(text: string): { text: string; at: number | null }[] {
  const re = /(?<![\d:])(?:(?:\d{1,2}:)?\d{1,3}:\d{2}(?![\d:])|(?:\d{1,2}\s*시간\s*)?\d{1,3}\s*분\s*\d{1,2}\s*초)/g;
  const out: { text: string; at: number | null }[] = [];
  let i = 0, prev: number | null = null;
  for (const m of text.matchAll(re)) {
    let at = parseTime(m[0]);
    if (at == null) continue;
    const gap = text.slice(i, m.index);
    // '1시간05분27초~06분00초' 처럼 끝에서 시간을 뺀 경우
    if (prev != null && at < prev && /^\s*[-~–—]\s*$/.test(gap)) at += Math.floor(prev / 3600) * 3600;
    if (gap) out.push({ text: gap, at: null });
    out.push({ text: m[0], at });
    prev = at; i = m.index + m[0].length;
  }
  if (i < text.length) out.push({ text: text.slice(i), at: null });
  return out;
}

function head(line: string): Draft | null {
  const l = line.match(LINK);
  if (l) {
    const start = parseInt(l[1] ?? '0', 10) * 3600 + parseInt(l[2] ?? '0', 10) * 60 + parseInt(l[3] ?? '0', 10);
    return { start, end: null, body: line.replace(l[0], '').replace(/^[\s\-*•·:]+/, '').trim() };
  }
  const m = line.match(HEAD);
  if (!m) return null;
  const start = parseTime(m[1]);
  if (start == null) return null;
  let end = m[2] ? parseTime(m[2]) : null;
  if (end != null && end <= start) end += Math.floor(start / 3600) * 3600;   // '1시간05분27초~06분00초' 처럼 끝에서 시간을 뺀 경우
  // '57분06초를 보면' 처럼 시간이 문장의 일부면 떼지 않고 문장 그대로 둔다.
  const glued = new RegExp(`${T}(?:을|를|은|는|이|가|에|의|과|와|까지)(?=[\\s가-힣])`).test(line) && PARTICLE.test(m[3]);
  return { start, end: end != null && end > start ? end : null, body: glued ? line.trim() : m[3].trim() };
}
/** 줄 앞이 아니라 가운데나 끝에 적은 시간('열어잡기(10분30초)'). 하나뿐일 때만 그 시간으로 보고, 글은 그대로 둔다. */
function inside(line: string): number | null {
  const all = line.match(new RegExp(`(?<![\\d:])${T}`, 'g')) ?? [];
  return all.length === 1 ? parseTime(all[0]) : null;
}

/** 메모 전체 → 장면들. 시간이 있는 줄에서 장면이 시작하고, 이어지는 줄은 그 장면의 설명이 된다.
 *  빈 줄 뒤에 시간 없이 시작하는 글은 어느 장면인지 알 수 없어 시간 없는 장면으로 남긴다(버리지 않는다). */
export function parseMemo(text: string): Draft[] {
  const out: Draft[] = [];
  let gap = true;
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) { gap = true; continue; }
    const h = head(line);
    const last = out[out.length - 1];
    if (h) out.push(h);
    else if (last && (!gap || !last.body)) last.body = last.body ? `${last.body}\n${line}` : line;
    else out.push({ start: inside(line), end: null, body: line });
    gap = false;
  }
  // 시간만 있고 글이 없는 줄도 장면이다.
  return out.map((d) => ({ ...d, body: (d.body || '피드백').slice(0, BODY_MAX) }));
}

/** 첫 줄은 제목, 나머지는 설명. */
export function splitBody(body: string): { title: string; text: string } {
  const [line, ...rest] = body.split('\n');
  const text = rest.join('\n').trim();
  if (line.length <= TITLE_MAX) return { title: line, text };
  // 첫 줄이 길면 첫 문장만 제목으로. 그것도 길면 앞부분만 제목으로 쓰고, 글은 통째로 아래에 둔다.
  const m = line.match(/^(.{4,}?[.?!]+)\s+(.+)$/);
  if (m && m[1].length <= TITLE_MAX) return { title: m[1], text: [m[2], ...rest].join('\n').trim() };
  return { title: `${line.slice(0, TITLE_MAX - 4).trim()}…`, text: body };
}
/** 틀 구간(초). 시간이 없으면 null. */
export function clipOf(s: { start: number | null; end: number | null }): { from: number; to: number } | null {
  if (s.start == null) return null;
  return { from: Math.max(0, s.start - LEAD), to: s.end ?? s.start + LENGTH };
}
export function videoId(url: string): string | null {
  return url.match(/(?:youtu\.be\/|[?&]v=|\/(?:live|shorts|embed)\/)([\w-]{11})/)?.[1] ?? null;
}
export const watchUrl = (id: string, at = 0): string => `https://www.youtube.com/watch?v=${id}&t=${at}s`;
/** 재생이 구간 끝을 막 지났나. 손으로 멀리 건너뛴 것은 끝난 것으로 보지 않는다(보던 사람을 멈추지 않게). */
export const passedEnd = (before: number, now: number, to: number): boolean => before < to && now >= to && now - before < 2;
