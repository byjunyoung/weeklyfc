// src/lib/api.ts — 서버 호출은 여기 한 곳. 2026-09-24 에 Apps Script → Supabase RPC 로 옮겼다.
// 공개 함수(fetchData·refresh·login·write·fetchFull)의 모양은 그대로라 화면은 모른다.
// 2026-09-24 티어 게임: 스텝퍼(writeStats)를 걷고 대결 한 판(vote)을 더했다.
// 2026-09-24 본인인증: 관리자 PIN 을 없애고 로그인 세션(auth.ts)으로 — 로그인 중이면 모든 호출에 토큰을 싣는다.
// 2026-11-06 등번호: 보이는 번호(jersey)를 고유 번호(num)와 나눴다 — pickJersey 로 각자 고르고 티어가 높으면 맞바꾼다.
// 2026-09-25 매치: 팀짜기를 날짜로 저장(saveMatch)한다. 투표 기능은 2026-11-06 에 뺐다 — 서버가 아직 보내는 표 칸은 읽지 않는다.
import { accessToken, cachedMe, session, setCachedMe, type Me } from './auth.ts';
import { SUPABASE_KEY, SUPABASE_URL, send } from './backend.ts';
import type { Mark, Draft, Scene, Scope } from './scenes.ts';
import { STAT_KEYS, type Data, type Match, type MatchTeam, type Placing, type Player, type RotationRow, type StatKey, type StatLogRow, type VestKey } from './types.ts';

// v3: matches 가 생겼다(2026-09-25) — 옛 캐시엔 그 칸이 없어 화면이 깨지므로 키를 올려 한 번 버린다.
// v4: 로그인하지 않으면 일부만 온다(2026-12-31) — 전에 받아 둔 전체 데이터(v3)를 지운다.
const CACHE_KEY = 'wfc_cache_v4';   // jersey 가 없는 옛 캐시는 cached() 가 num 으로 채워 읽는다(키는 그대로)
export const EMPTY: Data = { players: [], rotation: [], statLog: [], matches: [] };

type Raw = Record<string, unknown>;
const num = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const numOrNull = (v: unknown): number | null => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));
const bool = (v: unknown): boolean => v === true || String(v).toUpperCase() === 'TRUE';
const day = (v: unknown): string => String(v ?? '').slice(0, 10);
const POS = ['GK', 'DF', 'MF', 'FW'] as const;
/** 등번호 — 양의 정수만 받고, 없거나 깨졌으면 고유 번호와 같게(옛 캐시·옛 서버 응답도 그대로 읽힌다). */
const jerseyOf = (v: unknown, fallback: number): number => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : fallback; };

export function normalizePlayer(r: Raw): Player {
  const pos = String(r.pos ?? '').toUpperCase();
  const p: Player = {
    num: num(r.num), jersey: jerseyOf(r.jersey, num(r.num)), name: String(r.name ?? '').trim(), pos: POS.find((x) => x === pos) ?? '',
    detail: String(r.detail ?? ''), foot: String(r.foot ?? ''), vest: numOrNull(r.vest), note: String(r.note ?? ''),
    pace: num(r.pace), dribble: num(r.dribble), pass: num(r.pass), shoot: num(r.shoot), defend: num(r.defend), stamina: num(r.stamina),
    rot: numOrNull(r.rot), avatar: String(r.avatar ?? ''),
  };
  if (r.phone !== undefined) p.phone = String(r.phone);
  return p;
}
export function normalizeRotation(r: Raw): RotationRow {
  return { year: num(r.year), month: num(r.month), p1: String(r.p1 ?? ''), p2: String(r.p2 ?? ''), done: bool(r.done) };
}
export function normalizeStatLog(r: Raw): StatLogRow | null {
  const field = String(r.field ?? '') as StatKey;
  if (!STAT_KEYS.includes(field)) return null;        // 모르는 칸은 버린다 — 화면이 이름을 못 붙인다
  const who = num(r.num);
  if (who <= 0) return null;
  return { ts: String(r.ts ?? ''), by: numOrNull(r.by), byName: String(r.by_name ?? '').trim(),
    num: who, field, before: num(r.before), after: num(r.after), via: String(r.via ?? ''),
    ...(numOrNull(r.opp) != null ? { opp: numOrNull(r.opp)!, oppName: String(r.opp_name ?? '').trim() } : {}) };
}

const VEST_KEYS: VestKey[] = ['none', 'orange', 'neon', 'black'];
/** 매치 한 줄. 모양이 깨진 팀·사람은 버린다. id 가 없으면 null. */
export function normalizeMatch(r: Raw): Match | null {
  const id = num(r.id);
  if (id <= 0) return null;
  const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
  const lineup: MatchTeam[] = arr(r.lineup).flatMap((t) => {
    const vest = VEST_KEYS.find((k) => k === t.vest);
    if (!vest) return [];
    const members = arr(t.members).map((m) => ({ num: numOrNull(m.num), name: String(m.name ?? '').trim() })).filter((m) => m.name);
    return members.length ? [{ vest, members }] : [];
  });
  const quarters = (Array.isArray(r.quarters) ? r.quarters : []).filter((q): q is number => Number.isInteger(q) && q >= 0);
  return { id, date: day(r.date), lineup, video: String(r.video ?? '').trim(),
    opponent: String(r.opponent ?? '').trim(), scoreUs: numOrNull(r.score_us), scoreThem: numOrNull(r.score_them),
    time: String(r.time ?? '').trim(), place: String(r.place ?? '').trim(),
    ...(quarters.length > 1 ? { quarters } : {}),
    ...(r.people !== undefined ? { people: num(r.people) } : {}) };
}

export function normalizeData(d: Raw): Data {
  const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
  return { players: arr(d.players).map(normalizePlayer).filter((p) => p.num > 0),
    rotation: arr(d.rotation).map(normalizeRotation),
    // 최신이 위로 — 서버는 오래된 것부터 보낸다(옛 시트와 같은 순서)라 뒤집는다.
    statLog: arr(d.statLog).map(normalizeStatLog).filter((x): x is StatLogRow => x !== null).reverse(),
    matches: arr(d.matches).map(normalizeMatch).filter((m): m is Match => m !== null), placing: normalizePlacing(d.placing), ...(d.limited === true ? { limited: true } : {}),
    ...(Array.isArray(d.schedule) ? { schedule: arr(d.schedule).map((r) => ({ date: day(r.date), time: String(r.time ?? '').trim(), place: String(r.place ?? '').trim() })) } : {}) };
}
/** 옛 캐시(v3)엔 이 칸이 없다 — 기본 기준 3명, 진행 없음으로 채운다. */
export function normalizePlacing(v: unknown): Placing {
  const r = (v && typeof v === 'object' ? v : {}) as Raw;
  const c = (r.count && typeof r.count === 'object' ? r.count : {}) as Raw;
  return { need: num(r.need) || 3, count: Object.fromEntries(Object.entries(c).map(([k, n]) => [Number(k), num(n)])) };
}

// jersey 는 새 선수를 넣을 때만 서버가 쓰고, 고칠 때는 무시한다(등번호는 pickJersey 로만 바뀐다).
export const serializePlayer = (p: Player): Raw => ({ ...p, jersey: p.jersey, vest: p.vest ?? '', rot: p.rot ?? '', avatar: p.avatar ?? '' });
export const serializeRotation = (r: RotationRow): Record<string, string | number> => ({ year: r.year, month: r.month, p1: r.p1, p2: r.p2, done: r.done ? 'TRUE' : 'FALSE' });

/** 응답을 기다리는 한도. 넘기면 끊고 오류로 돌린다.
 *  카톡 인앱 브라우저에서 이 요청이 **실패가 아니라 멈춤**으로 끝나는 걸 확인했다
 *  (2026-09-22, 12초 무응답). 오류가 안 나니 화면이 "불러오는 중"에서 영영 굳었다.
 *  정상 왕복은 3~4초라 15초면 느린 회선에도 넉넉하면서 멈춤은 붙잡는다. */
export const TIMEOUT_MS = 15000;

/** 관리자 쓰기 액션 → DB 함수 이름. 화면은 옛 액션 이름으로 부른다. */
export const RPC_OF: Record<string, string> = {
  writePlayer: 'write_player', deletePlayer: 'delete_player', writeRotation: 'write_rotation',
};

/** DB 함수 하나를 부른다 — POST · JSON 본문 · apikey 헤더. 로그인 중이면 Authorization 에 토큰을 싣는다
 *  (서버가 auth.uid() 로 누구인지 정한다). 공개 키는 Authorization 에 넣지 않는다. */
export async function rpc(fn: string, args: Record<string, unknown> = {}, base: string = SUPABASE_URL, key: string = SUPABASE_KEY): Promise<Raw> {
  // 토큰을 먼저 얻고 나서 제한시간을 잰다 — 갱신 왕복이 요청 제한시간을 갉아먹지 않게.
  // 로그인 전이면 기다리지 않는다(요청이 같은 박자에 바로 나간다).
  const token = session() ? await accessToken() : null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const { ok, status, json } = await send(`${base}/rest/v1/rpc/${fn}`, {
      method: 'POST', signal: ac.signal, headers,
      body: JSON.stringify(args),
    });
    // DB 함수가 raise exception 으로 알린 문구는 PostgREST 오류 응답의 message 에 담겨 온다.
    if (!ok) throw new Error(String(json.message ?? `서버 오류 ${status}`));
    return json;
  } catch (e) {
    // 끊은 것과 진짜 네트워크 오류를 다른 문구로 — 배너만 보고도 어느 쪽인지 알게.
    if ((e as Error).name === 'AbortError') throw new Error(`${TIMEOUT_MS / 1000}초 동안 응답이 없습니다`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export function cached(): Data | null {
  try {
    localStorage.removeItem('wfc_cache_v3');
    const s = localStorage.getItem(CACHE_KEY); if (!s) return null;
    const d = JSON.parse(s) as Data;
    // 등번호가 생기기 전에 저장된 캐시 — 화면이 undefined 를 찍지 않게 고유 번호로 채운다.
    if (Array.isArray(d.players)) d.players = d.players.map((p) => (Number.isInteger(p.jersey) && p.jersey > 0 ? p : { ...p, jersey: p.num }));
    return d;
  } catch { return null; }
}
function saveCache(d: Data): void { try { localStorage.setItem(CACHE_KEY, JSON.stringify(d)); } catch {} }
export async function fetchData(): Promise<Data> { return normalizeData(await rpc('get_all')); }

let inflight: Promise<Data> | null = null;
let lastErr: string | null = null;
/** 마지막 refresh() 실패 메시지. 성공하면 null. Shell.astro가 배너에 쓴다. */
export function lastError(): string | null { return lastErr; }
/** 동시에 여러 곳(Shell + 각 페이지)에서 불러도 서버 왕복은 한 번만 나간다. */
export async function refresh(): Promise<Data> {
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const d = await fetchData();
      saveCache(d);
      lastErr = null;
      window.dispatchEvent(new CustomEvent<Data>('wfc:data', { detail: d }));
      return d;
    } catch (e) {
      lastErr = (e as Error).message || '연결 실패';
      window.dispatchEvent(new CustomEvent<string>('wfc:error', { detail: lastErr }));
      throw e;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
/** 로그인 상태가 바뀐 뒤 — 볼 수 있는 범위가 달라지므로 저장해 둔 것을 버리고 새로 읽는다. */
export async function reload(): Promise<void> {
  if (inflight) await inflight.catch(() => {});
  try { localStorage.removeItem(CACHE_KEY); } catch {}
  await refresh().catch(() => {});
}
/** 캐시가 있으면 즉시 한 번, 서버 응답이 오면 다시 한 번 render. 이후 wfc:data 마다. */
export function onData(render: (d: Data) => void): void {
  const c = cached(); if (c) render(c);
  window.addEventListener('wfc:data', (e) => render((e as CustomEvent<Data>).detail));
  refresh().catch(() => { if (!c) render(EMPTY); });
}
/** 관리자 계정인가(서버 me().admin). 켜고 끄는 단계 없이 늘 관리자 화면이다(2026-12-31). 서버도 매 호출 다시 확인한다. */
export function isAdmin(): boolean { return !!cachedMe().admin; }

/** 로그인한 사람을 서버에서 다시 읽어 저장한다(이름 차지·관리자·오늘 판수). 로그인 전이면 {login:false}. */
export async function refreshMe(): Promise<Me> {
  if (!session()) { const none = { login: false }; setCachedMe(none); return none; }
  const r = (await rpc('me')) as Me;
  setCachedMe(r);
  return r;
}
/** 번호 확인이 틀렸거나 막혔으면 서버는 raise 대신 {ok:false, error} 로 답한다(틀린 시도 기록이 되돌려지지 않게) — 그 문구로 던진다. */
function proofOk(r: Raw): void { if (r.ok === false) throw new Error(String(r.error ?? '본인 확인에 실패했습니다')); }
/** 명단 번호 차지 — 그 선수의 등록 전화번호 뒤 4자리로 본인 확인(2026-11-13). 먼저 고른 사람이 차지한다(관리자가 풀어 준다). */
export async function claim(num: number, last4: string): Promise<Me> { proofOk(await rpc('claim', { p_num: num, p_last4: last4 })); return refreshMe(); }
/** 새 팀원이 스스로 등록한다. 초대 코드가 맞으면 바로 팀원이 된다. */
export async function joinTeam(v: { code: string; name: string; phone: string; pos: string; foot: string; birth: number | null }): Promise<void> {
  await rpc('join_team', { p_code: v.code, p_name: v.name, p_phone: v.phone, p_pos: v.pos, p_foot: v.foot, p_birth: v.birth });
  await Promise.all([refresh(), refreshMe()]);
}
/** 이미 차지된 번호들(누가인지는 안 알려 준다). */
export async function claimedNums(): Promise<number[]> { const r = await rpc('claimed_nums'); return Array.isArray(r) ? (r as unknown[]).map(Number) : []; }
export type MemberRow = { num: number; email: string; claimed_at: string };
export async function adminMembers(): Promise<MemberRow[]> { const r = await rpc('admin_members'); return Array.isArray(r) ? (r as MemberRow[]) : []; }
/** 선수 등록 초대 코드. 관리자만. */
/** 모임 통장 한 줄. 팀원이 아니면 빈 글자. */
export async function teamAccount(): Promise<string> { return String(await rpc('team_account') ?? ''); }
export async function adminJoinCode(): Promise<string> { return String(await rpc('admin_join_code') ?? ''); }
export async function adminRelease(num: number): Promise<void> { await rpc('admin_release', { p_num: num }); }
/** 잘못 고른 이름 바꾸기 — 본인은 한 번만, 고를 때처럼 번호 뒤 4자리 확인. 그 계정이 옛 이름으로 한 판정도 따라 옮겨진다. */
export async function changeClaim(num: number, last4: string): Promise<Me> { proofOk(await rpc('change_claim', { p_num: num, p_last4: last4 })); return refreshMe(); }
/** 관리자: from 번에 붙은 계정을 to 번으로(기록도 같이). */
export async function adminMove(from: number, to: number): Promise<void> { await rpc('admin_move', { p_from: from, p_to: to }); }

/** 관리자 쓰기 → 성공하면 refresh()까지. 실패는 throw. 관리자인지는 서버가 토큰으로 다시 확인한다. */
export async function write(action: string, payload: unknown): Promise<Raw> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  const fn = RPC_OF[action]; if (!fn) throw new Error(`알 수 없는 액션: ${action}`);
  const r = await rpc(fn, { p_payload: payload });
  // 쓰기가 끝나기 전부터 돌고 있던 read는 이 쓰기보다 옛 데이터를 볼 수 있다 — 그게 끝나길 기다렸다가 새로 한 번 더 refresh.
  if (inflight) await inflight.catch(() => {});
  await refresh();
  return r;
}
/** 배치 대결 결과(2026-09-28) — 여섯 항목을 한 번에. 관리자만, 기록엔 via = 'place' 로 남는다. */
export async function placePlayer(num: number, stats: Record<StatKey, number>): Promise<void> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  await rpc('place_player', { p_num: num, p_stats: stats });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}
/** 내 처음 능력치. 능력치가 하나도 없을 때 한 번만 된다. */
export async function setFirstStats(stats: Record<StatKey, number>): Promise<void> {
  await rpc('set_first_stats', { p_stats: stats });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}
/** 등번호 고르기(2026-11-06 "이미 차지한 번호면 티어가 높으면 뺏을 수 있게"). num 을 주면 관리자가 그 선수의 번호를 정한다.
 *  주인 있는 번호는 서버가 티어를 보고 맞바꾸거나 거절한다 — 거절 문구(한국어)는 그대로 throw 되니 호출부가 보여 준다.
 *  끝나면 모두가 보는 데이터를 다시 읽는다(다른 쓰기 경로와 같은 방식). */
export async function pickJersey(jersey: number, num?: number): Promise<{ jersey: number; swapped: string | null }> {
  const r = await rpc('pick_jersey', { p_jersey: jersey, p_num: num ?? null });
  if (inflight) await inflight.catch(() => {});
  await refresh().catch(() => {});   // 번호는 이미 바뀌었다 — 다시 읽기가 실패해도 성공으로 알린다(실패로 알리면 한 번 더 누르게 된다)
  return { jersey: Number(r.jersey) || jersey, swapped: typeof r.swapped === 'string' && r.swapped ? r.swapped : null };
}
export async function fetchFull(): Promise<Data> { return normalizeData(await rpc('get_all_full')); }
/** 번호별 연락처 — 이름을 고른 팀원·관리자만 받는다(2026-11-03). 그 밖엔 빈 객체. */
export async function fetchPhones(): Promise<Record<number, string>> {
  const r = await rpc('member_phones');
  const out: Record<number, string> = {};
  for (const [k, v] of Object.entries(r ?? {})) if (typeof v === 'string' && v.trim()) out[Number(k)] = v.trim();
  return out;
}

/** 대결 한 판의 서버 응답(public.vote). */
export type VoteResult = { ts: string; field: StatKey; by: number | null; by_name: string;
  win: { num: number; before: number; after: number }; lose: { num: number; before: number; after: number } };

/** 대결 결과를 데이터에 얹는다 — 두 선수 숫자를 고치고, 실제로 바뀐 쪽만 기록 줄을 맨 위에.
 *  서버가 남긴 것과 같은 모양이라 다시 읽지 않아도 화면이 맞는다. 원본은 건드리지 않는다. */
export function applyVote(d: Data, r: VoteResult): Data {
  const after = new Map([[r.win.num, r.win.after], [r.lose.num, r.lose.after]]);
  const players = d.players.map((p) => (after.has(p.num) ? { ...p, [r.field]: after.get(p.num)! } : p));
  const rows: StatLogRow[] = [r.win, r.lose].filter((x) => x.before !== x.after).map((x) => ({
    ts: r.ts, by: r.by, byName: r.by_name, num: x.num, field: r.field, before: x.before, after: x.after, via: 'game',
  }));
  return { ...d, players, statLog: [...rows, ...d.statLog] };
}

/** 대결 한 판. 로그인 + 이름 차지가 있어야 한다 — 누른 사람은 서버가 토큰으로 정한다(본인인증 2026-09-24).
 *  하루 30판·같은 선수 3번 제한도 서버가 센다. 판마다 전체를 다시 읽지 않는다: 응답으로 캐시와 내 오늘 판수를 고친다. */
export async function vote(field: StatKey, win: number, lose: number): Promise<VoteResult> {
  const raw = await rpc('vote', { p_field: field, p_win: win, p_lose: lose });
  const r: VoteResult = {
    ts: String(raw.ts ?? ''), field, by: numOrNull(raw.by), by_name: String(raw.by_name ?? ''),
    win: raw.win as VoteResult['win'], lose: raw.lose as VoteResult['lose'],
  };
  const m = cachedMe();
  const by = { ...(m.todayBy ?? {}) };
  for (const n of [win, lose]) by[n] = (by[n] ?? 0) + 1;
  setCachedMe({ ...m, today: (m.today ?? 0) + 1, todayBy: by });
  const base = cached();
  if (base) {
    const d = applyVote(base, r);
    saveCache(d);
    window.dispatchEvent(new CustomEvent<Data>('wfc:data', { detail: d }));
  }
  return r;
}

// ── 매치 (2026-09-25) ──────────────────────────────────
/** 팀짜기 결과를 그날 매치로 저장(관리자). 같은 날짜면 서버가 덮어쓴다. 끝나면 다시 읽는다. */
export async function saveMatch(date: string, lineup: MatchTeam[], video: string | null = null, opponent: string | null = null): Promise<number> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  // video·opponent 가 null 이면 서버가 이미 있던 값을 지킨다. opponent '' = 자체전, 이름 = 상대팀전(2026-09-28).
  const r = await rpc('save_match', { p_date: date, p_lineup: lineup, p_video: video, p_opponent: opponent });
  if (inflight) await inflight.catch(() => {});
  await refresh();
  return num(r.id);
}
export type CalendarState = { connected: boolean; note: string; count: number };
const calendarOf = (r: Raw): CalendarState => ({ connected: r.connected === true, note: String(r.note ?? ''), count: num(r.count) });
/** 구글 캘린더 연결 상태(관리자). 주소는 돌려주지 않는다. */
export async function calendarState(): Promise<CalendarState> { return calendarOf(await rpc('calendar_state')); }
/** 내 캘린더 구독 키. 이름을 안 골랐으면 null. */
export async function myCalendarKey(): Promise<string | null> { const k = (await rpc('my_calendar')).key; return typeof k === 'string' ? k : null; }
export async function setCalendar(url: string): Promise<CalendarState> {
  const s = calendarOf(await rpc('set_calendar', { p_url: url }));
  if (inflight) await inflight.catch(() => {});
  await refresh().catch(() => {});
  return s;
}
/** 경기 시간과 구장(관리자). 빈 글자면 지운다. */
export async function setMatchPlan(id: number, time: string, place: string): Promise<void> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  await rpc('set_match_plan', { p_id: id, p_time: time, p_place: place });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}
/** 매치의 유튜브 링크만 붙이거나 고친다(관리자). '' 이면 지운다. */
export async function setMatchVideo(id: number, video: string): Promise<void> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  await rpc('set_match_video', { p_id: id, p_video: video });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}
export async function deleteMatch(id: number): Promise<void> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  await rpc('delete_match', { p_id: id });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}

// ── 능력치 기록 전체 · 오늘 활동 (2026-09-28) ─────────────────
/** 한 선수의 능력치 기록 전부(오래된 것부터). get_all 은 선수마다 8줄만 싣는다 — 선수 페이지에서 따로 읽는다. */
export async function fetchStatHistory(playerNum: number): Promise<StatLogRow[]> {
  const r = await rpc('stat_history', { p_num: playerNum });
  return (Array.isArray(r) ? (r as Raw[]) : []).map(normalizeStatLog).filter((x): x is StatLogRow => x !== null);
}
export type TodayStats = { visitors: number; members: number; duels: number };
export async function fetchTodayStats(): Promise<TodayStats> {
  const r = await rpc('today_stats');
  return { visitors: num(r.visitors), members: num(r.members), duels: num(r.duels) };
}
/** 페이지를 볼 때마다 한 번 — 서버는 기기·하루 한 줄에 페이지뷰를 더한다(관리자 통계, 2026-09-28).
 *  기기 id 는 이 브라우저가 만든 난수라 누구인지 알 수 없다. 로그인 중이면 서버가 선수 번호를 같이 남긴다.
 *  실패해도 화면엔 아무 영향이 없게 조용히 넘긴다. */
export function hit(): void {
  try {
    let dev = localStorage.getItem('wfc_device');
    if (!dev) { dev = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join(''); localStorage.setItem('wfc_device', dev); }
    rpc('hit', { p_device: dev }).catch(() => {});
  } catch { /* 저장소가 막힌 브라우저 — 세지 않는다 */ }
}

// ── 관리자 통계 (2026-09-28) ─────────────────────────────────
export type StatDay = { day: string; devices: number; members: number; views: number; duels: number };
export type StatPerson = { num: number; name: string; claimedAt: string | null; lastVisit: string | null; visitDays: number; views: number;
  duels: number; lastDuel: string | null };
/** 기간 요약(서버 계산) — 방문 기기(서로 다른)·접속 팀원·페이지뷰·대결·활동 팀원(방문 또는 대결). */
export type StatSummary = { devices: number; members: number; views: number; duels: number; active: number };
export type AdminStats = { today: string; from: string; summary: StatSummary; days: StatDay[]; people: StatPerson[] };
/** days: 1 = 오늘, 7, 30, null = 전체(2026-09-29 기간 필터). */
export async function fetchAdminStats(days: number | null = 7): Promise<AdminStats> {
  const r = await rpc('admin_stats', { p_days: days });
  const sm = (r.summary ?? {}) as Raw;
  const arr = (v: unknown): Raw[] => (Array.isArray(v) ? (v as Raw[]) : []);
  const str = (v: unknown): string | null => (v == null || v === '' ? null : String(v));
  return {
    today: String(r.today ?? ''), from: String(r.from ?? ''),
    summary: { devices: num(sm.devices), members: num(sm.members), views: num(sm.views), duels: num(sm.duels), active: num(sm.active) },
    days: arr(r.days).map((d) => ({ day: String(d.day ?? ''), devices: num(d.devices), members: num(d.members), views: num(d.views), duels: num(d.duels) })),
    people: arr(r.people).map((p) => ({ num: num(p.num), name: String(p.name ?? ''), claimedAt: str(p.claimed_at), lastVisit: str(p.last_visit),
      visitDays: num(p.visit_days), views: num(p.views), duels: num(p.duels), lastDuel: str(p.last_duel) })),
  };
}

/** 상대팀 매치 스코어(관리자, 2026-09-28). 둘 다 null 이면 지운다. */
export async function setMatchScore(id: number, us: number | null, them: number | null): Promise<void> {
  if (!isAdmin()) throw new Error('관리자만 할 수 있습니다');
  await rpc('set_match_score', { p_id: id, p_us: us, p_them: them });
  if (inflight) await inflight.catch(() => {});
  await refresh();
}

// ── 멤버십 · 장면 노트 (2026-12-30) ───────────────────────────
// 장면(화면에서는 「피드백」)은 볼 수 있는 사람에게만 온다. 남지 않게 브라우저에 저장하지 않는다.
export type Membership = { paid: boolean; canWrite: boolean; until: string | null };
export type MatchScenes = { locked: boolean; login: boolean; canWrite: boolean; canReply: boolean; others: { start: number | null; by: string; to: string[]; secret: boolean }[]; total: number; scenes: Scene[] };
const asMembership = (r: Raw): Membership => ({ paid: r.paid === true, canWrite: r.canWrite === true, until: typeof r.until === 'string' && r.until ? r.until : null });
/** 경기별 장면 개수. 누구나 본다. */
export async function fetchSceneCounts(): Promise<Record<number, number>> {
  return Object.fromEntries(Object.entries(await rpc('scene_counts')).map(([k, v]) => [Number(k), num(v)]));
}
/** 나를 태그한 피드백 개수(경기별). 내가 쓴 것은 빼고 센다. */
export async function fetchMyFeedback(): Promise<Record<number, number>> {
  return Object.fromEntries(Object.entries(await rpc('my_feedback')).map(([k, v]) => [Number(k), num(v)]));
}
export type GotScene = { id: number; match: number; date: string; start: number | null; body: string; mark: Mark; by: string; fresh: boolean };
/** 나를 지정한 피드백 전부. 안 읽은 것 먼저, 그다음 최근 경기부터. */
export async function fetchMyFeedbackList(): Promise<GotScene[]> {
  const r: unknown = await rpc('my_feedback_list');
  return (Array.isArray(r) ? (r as Raw[]) : []).map((x) => ({ id: num(x.id), match: num(x.match), date: String(x.date ?? ''), start: numOrNull(x.start), body: String(x.body ?? ''), mark: String(x.mark ?? '') as Mark, by: String(x.by ?? ''), fresh: x.fresh === true }));
}
/** 공지. recent = 한 달 안의 글(홈에 보이는 기간), fresh = 내가 아직 안 연 글. */
export type Post = { id: number; title: string; body: string; date: string; edited: boolean; recent: boolean; fresh: boolean };
export async function fetchPosts(): Promise<Post[]> {
  const r: unknown = await rpc('posts');
  return (Array.isArray(r) ? (r as Raw[]) : []).map((x) => ({ id: num(x.id), title: String(x.title ?? ''), body: String(x.body ?? ''), date: String(x.date ?? ''), edited: x.edited === true, recent: x.recent === true, fresh: x.fresh === true }));
}
/** 공지를 올리거나(id 가 null) 고친다. 글 번호를 돌려준다. */
export async function savePost(id: number | null, title: string, body: string): Promise<number> { return num((await rpc('save_post', { p_id: id, p_title: title, p_body: body })).id); }
export async function deletePost(id: number): Promise<void> { await rpc('delete_post', { p_id: id }); }
export async function readPost(id: number): Promise<void> { await rpc('read_post', { p_id: id }); }
export type Notice = { id: number; kind: string; title: string; url: string; fresh: boolean; date: string };
/** mail 은 메일로도 받는지, mailTo 는 받는 주소, list 는 내 알림, fresh 는 경기마다 내가 아직 안 읽은 받은 피드백 수. */
export type Notices = { list: Notice[]; fresh: Record<number, number>; mail: boolean; mailTo: string };
export async function fetchNotices(): Promise<Notices> {
  const r = await rpc('my_notices');
  const list = Array.isArray(r.list) ? (r.list as Raw[]) : [];
  return {
    mail: r.mail === true, mailTo: String(r.mail_to ?? ''),
    list: list.map((x) => ({ id: num(x.id), kind: String(x.kind ?? ''), title: String(x.title ?? ''), url: String(x.url ?? '/'), fresh: x.fresh === true, date: String(x.date ?? '') })),
    fresh: Object.fromEntries(Object.entries((r.fresh ?? {}) as Raw).map(([k, v]) => [Number(k), num(v)])),
  };
}
export async function setMail(on: boolean): Promise<void> { await rpc('set_mail', { p_on: on }); }
/** 비우면 로그인한 계정의 메일로 돌아간다. 실제로 받을 주소를 돌려준다. */
export async function setMailTo(to: string): Promise<string> { return String(((await rpc('set_mail_to', { p_to: to })) as Raw).mail_to ?? ''); }
/** 의견 보내기. 관리자에게 메일로 간다. anon 이면 서버가 이름을 남기지 않는다. */
export async function addSuggestion(body: string, anon: boolean): Promise<void> { await rpc('add_suggestion', { p_body: body, p_anon: anon }); }
export async function readNotices(): Promise<void> { await rpc('read_notices'); }
export async function fetchMyMembership(): Promise<Membership> { return asMembership(await rpc('my_membership')); }
export async function fetchMatchScenes(matchId: number): Promise<MatchScenes> {
  const r = await rpc('match_scenes', { p_match: matchId });
  const list = Array.isArray(r.scenes) ? (r.scenes as Raw[]) : [];
  return { locked: r.locked !== false, login: r.login === true, canWrite: r.canWrite === true, canReply: r.canReply === true, total: num(r.total),
    others: (Array.isArray(r.others) ? (r.others as Raw[]) : []).map((x) => ({ start: numOrNull(x.start), by: String(x.by ?? ''), to: (Array.isArray(x.to) ? x.to : []).map(String), secret: x.secret === true })),
    scenes: list.map((s) => ({ id: num(s.id), start: numOrNull(s.start), end: numOrNull(s.end), body: String(s.body ?? ''), tag: String(s.tag ?? '') as Scene['tag'], mark: String(s.mark ?? '') as Scene['mark'], by: String(s.by ?? ''), mine: s.mine === true, scope: s.secret === true ? 'me' : s.only === true ? 'only' : 'all',
      likes: num(s.likes), liked: s.liked === true, canLike: s.canLike === true, myReads: numOrNull(s.myReads),
      reads: (Array.isArray(s.reads) ? (s.reads as Raw[]) : []).map((x) => ({ num: num(x.num), name: String(x.name ?? ''), n: num(x.n) })),
      replies: (Array.isArray(s.replies) ? (s.replies as Raw[]) : []).filter((x) => x.gone !== true).map((x) => ({ id: num(x.id), by: String(x.by ?? ''), jersey: num(x.jersey), pos: String(x.pos ?? '') as Player['pos'], body: String(x.body ?? ''), date: String(x.date ?? ''), time: String(x.time ?? ''), mine: x.mine === true })),
      who: (Array.isArray(s.who) ? (s.who as Raw[]) : []).map((w) => ({ num: num(w.num), name: String(w.name ?? '') })) })) };
}
export async function addScenes(matchId: number, rows: Draft[], who: number[]): Promise<void> { await rpc('add_scenes', { p_match: matchId, p_rows: rows, p_who: who }); }
export async function updateScene(s: Pick<Scene, 'id' | 'start' | 'end' | 'body' | 'tag' | 'mark'>, who?: number[], scope?: Scope): Promise<void> {
  await rpc('update_scene', { p_id: s.id, p_start: s.start, p_end: s.end, p_body: s.body, p_tag: s.tag, p_mark: s.mark, ...(who ? { p_who: who, p_scope: scope } : {}) });
}
/** 받은 피드백에 좋아요를 누르거나 취소한다. */
export async function likeScene(id: number, on: boolean): Promise<void> { await rpc('like_scene', { p_id: id, p_on: on }); }
/** 받은 피드백을 한 번 읽었다고 남긴다. 지금까지 읽은 횟수를 돌려준다. */
export async function readScene(id: number): Promise<number> { return num((await rpc('read_scene', { p_id: id })).n); }
export type RankRow = { rank: number; num: number; name: string; score: number };
/** 받은 좋아요 수로 매긴 피드백 랭킹 5위까지. 이름을 고른 팀원에게만 온다. */
export async function fetchFeedbackRank(): Promise<RankRow[]> {
  const r = await rpc('feedback_rank');
  return (Array.isArray(r.rows) ? (r.rows as Raw[]) : []).map((x) => ({ rank: num(x.rank), num: num(x.num), name: String(x.name ?? ''), score: num(x.score) }));
}
/** 팀의 최근 활동 한 줄. 같은 사람이 같은 날 같은 경기에 남긴 것은 n 으로 묶여 온다. */
export type Act = { kind: 'feedback' | 'reply' | 'join'; num: number; match: number | null; date: string; n: number; at: string };
export type Activity = { list: Act[]; week: { n: number; people: number } };
export async function fetchActivity(): Promise<Activity> {
  const r = await rpc('team_activity'), w = (r.week ?? {}) as Raw;
  return { week: { n: num(w.n), people: num(w.people) },
    list: (Array.isArray(r.list) ? (r.list as Raw[]) : []).map((x) => ({ kind: String(x.kind) as Act['kind'], num: num(x.num), match: numOrNull(x.match), date: String(x.date ?? ''), n: num(x.n), at: String(x.at ?? '') })) };
}
export async function deleteScene(id: number): Promise<void> { await rpc('delete_scene', { p_id: id }); }
/** 피드백에 댓글을 단다. */
export async function addReply(sceneId: number, body: string): Promise<void> { await rpc('add_reply', { p_scene: sceneId, p_body: body }); }
export async function deleteReply(id: number): Promise<void> { await rpc('delete_reply', { p_id: id }); }
