// src/lib/kakao.ts — 단톡방과 홈페이지 사이의 글(2026-12-31). 카톡에서 하던 방식은 그대로 두고,
// 붙여 넣은 글은 읽고(명단·팀·자기소개), 붙여 넣을 글은 써 준다(전날 공지·정산·영상). 순수 함수만.
import { autoBalance, shortName, VESTS, type Guest, type TeamsState, guestKey, playerKey, MIN_TEAMS, nameMapOf } from './teams.ts';
import type { Match, MatchTeam, Player } from './types.ts';

// ── 명단 읽기 ────────────────────────────────────────────────
export type Parsed = { picked: number[]; guests: Guest[]; assign: Record<string, number>; teams: number | null; unknown: string[] };
/** 단톡방 별명 → 선수 번호(0 = 용병). 한 번 고르면 이 기기가 기억한다. */
export type Alias = Record<string, number>;

const clean = (s: string): string => s.replace(/[\u200b-\u200f\u2060\ufeff]/g, '').replace(/\s*\([^)]*\)?\s*$/, '').replace(/^[\s@\-*•·✅☑️✔️\d]*[.)]?\s*/u, '').replace(/[\s,.!~]+$/, '').trim();
const VEST_WORD: Array<[RegExp, number]> = [[/노\s*조끼/, 0], [/주황/, 1], [/야광|형광|노란/, 2], [/검정|검은/, 3], [/조끼/, 1]];
const GUEST = /^(.*?)\s*(용병|게스트|친구|지인|동생|사촌동생)\s*(?:([+＋x×]?)\s*(\d{1,2})\s*(명?))?$/;

/** 이름 하나를 명단에서 찾는다. 전체 이름, 성 뗀 이름, 별명 순. 둘 이상이면 못 정한 것으로 둔다. */
export function findPlayer(token: string, players: Player[], alias: Alias = {}): number | null {
  if (token in alias) return alias[token];
  const t = token.replace(/\s/g, '');
  const full = players.filter((p) => p.name === t);
  if (full.length === 1) return full[0].num;
  const short = players.filter((p) => shortName(p.name) === t);
  if (short.length === 1) return short[0].num;
  // 「해피 길동」「jw길동」「홍길동(Gildong)」처럼 이름 앞뒤에 별명이 붙은 경우
  if (t.length > 2) {
    const has = players.filter((p) => t.includes(p.name));
    if (has.length === 1) return has[0].num;
    if (has.length === 0) {
      const tail = players.filter((p) => shortName(p.name).length >= 2 && (t.endsWith(shortName(p.name)) || t.startsWith(`${shortName(p.name)}(`)) && !/^[가-힣]{3}$/.test(t));
      if (tail.length === 1) return tail[0].num;
    }
  }
  return null;
}

/** 성 뗀 이름이 겹치는 사람들(길동 → 홍길동·고길동). 화면이 누구인지 고르게 한다. */
export const sameShort = (token: string, players: Player[]): Player[] => players.filter((p) => shortName(p.name) === token);

/** 단톡방 글(투표 명단, 지난 팀 공지)을 온 사람으로 읽는다. [노조끼] 같은 머리가 있으면 팀까지 나눈다.
 *  '*' 로 시작하는 안내 줄과 날짜·계좌 줄은 사람으로 보지 않는다. 못 찾은 이름은 버리지 않고 unknown 에 남긴다. */
export function parseRoster(text: string, players: Player[], alias: Alias = {}): Parsed {
  const out: Parsed = { picked: [], guests: [], assign: {}, teams: null, unknown: [] };
  let team: number | null = null, gi = 0, top = -1;
  const addGuest = (name: string) => {
    const id = `k${gi++}`;
    out.guests.push({ id, name: name.slice(0, 20) });
    if (team != null) out.assign[guestKey(id)] = team;
  };
  for (const raw of text.replace(/\r\n?|\u2028/g, '\n').split('\n')) {
    let line = raw.trim();
    const head = line.match(/^\[([^\]]+)\]\s*(?:\d+\s*명?)?\s*(.*)$/);
    if (head) {
      const v = VEST_WORD.find(([re]) => re.test(head[1]));
      team = v ? v[1] : null;
      if (team != null) top = Math.max(top, team);
      line = head[2];
    }
    if (!line || /^\*/.test(line) || /https?:|원씩|정산|공지|투표|\d{1,2}:\d{2}|\d{1,2}월\s*\d{1,2}일|\d[\d-]{8,}/.test(line)) continue;
    for (const part of line.split(/[/,，、|]|\s{2,}|\t/)) {
      const t = clean(part);
      if (!t || /^\(?\d*\s*명?\)?$/.test(t) || t.length > 14 || /(니다|세요|어요|아요|게요|네요|까요|있음|없음)$/.test(t)) continue;
      const g = t.match(GUEST);
      if (g && !(t in alias) && !players.some((p) => p.name === t)) {
        // 「용병+2」「용병 2명」은 두 사람, 「용병2」는 앞에 「용병1」이 있으면 두 번째 한 사람, 없으면 두 사람이다
        const who = g[1].trim(), seq = Number(g[4]) > 1 && !out.guests.some((x) => x.name.startsWith(`${who}${who ? ' ' : ''}${g[2]}`));
        const many = !!(g[3] || g[5]) || seq, n = many ? Math.min(12, Number(g[4]) || 1) : 1;
        const base = `${who}${who ? ' ' : ''}${g[2]}`;
        for (let i = 0; i < n; i++) addGuest(n > 1 ? `${base}${i + 1}` : !many && g[4] ? `${base}${g[4]}` : base);
        continue;
      }
      // 「길동 철수 영희」처럼 띄어쓰기로만 나눈 줄은 전부 명단에 있을 때만 여럿으로 읽는다
      const words = t.split(/\s+/);
      const many = words.length > 1 && findPlayer(t, players, alias) == null && words.every((w) => findPlayer(w, players, alias) != null);
      for (const w of many ? words : [t]) {
        const num = findPlayer(w, players, alias);
        if (num == null) { if (!out.unknown.includes(w)) out.unknown.push(w); }
        else if (num === 0) addGuest(w);
        else {
          if (!out.picked.includes(num)) out.picked.push(num);
          if (team != null) out.assign[playerKey(num)] = team;
        }
      }
    }
  }
  if (top >= 0) out.teams = Math.max(MIN_TEAMS, top + 1);
  return out;
}

const THREE_TEAMS = 15;   // 이 인원부터 세 팀. 단톡방에서 14명까지는 거의 두 팀, 17명부터는 세 팀이었다
/** 읽은 명단을 팀 짜기에 얹는다. 온 사람은 새 명단으로 바꾼다. 팀이 없는 명단이면 팀까지 바로 나누고,
 *  이미 나눠 둔 팀이 있으면 다시 섞지 않고 남아 있는 사람만 지킨다. */
export function applyRoster(st: TeamsState, r: Parsed, players: Player[], rnd?: () => number): TeamsState {
  if (r.teams != null) return { teams: r.teams, picked: r.picked, guests: r.guests, assign: r.assign };
  const assign: Record<string, number> = {};
  for (const n of r.picked) if (st.assign[playerKey(n)] != null) assign[playerKey(n)] = st.assign[playerKey(n)];
  const next = { ...st, picked: r.picked, guests: r.guests, assign };
  return Object.keys(assign).length ? next : autoBalance({ ...next, teams: r.picked.length + r.guests.length >= THREE_TEAMS ? 3 : 2 }, players, rnd);
}

// ── 자기소개 읽기 ─────────────────────────────────────────────
export type Intro = { name: string; phone: string; pos: Player['pos']; foot: string };
const POS_WORD: Array<[RegExp, Player['pos']]> = [[/GK|키퍼/i, 'GK'], [/윙\s*백|풀\s*백|수비|센터백|DF|CB|LB|RB|WB/i, 'DF'], [/공미|수미|미드|미들|중미|MF|CM|DM|AM/i, 'MF'], [/공격|윙|톱|스트라이커|FW|ST|LW|RW/i, 'FW']];
/** 포지션을 여러 개 적으면 먼저 적은 것이 주 포지션이다. */
function posOf(v: string): Player['pos'] {
  for (const part of v.split(/[,/·、\s]+/)) { const p = POS_WORD.find(([re]) => re.test(part)); if (p) return p[1]; }
  return '';
}
/** 입장 인사에 적은 이름·연락처·포지션·주발. 「이름 :」 꼴도, 줄만 나눠 적은 꼴도 읽는다. */
export function parseIntro(text: string): Intro {
  const out: Intro = { name: '', phone: '', pos: '', foot: '' };
  const lines = text.split(/\r?\n/).map((l) => l.replace(/^[\s\-•*]+/, '').trim()).filter(Boolean);
  const field = (re: RegExp) => { const l = lines.find((x) => re.test(x) && /[:：]/.test(x)); return l ? l.slice(l.search(/[:：]/) + 1).trim() : ''; };
  const ph = text.match(/01[016789][\s.\-]?\d{3,4}[\s.\-]?\d{4}/);
  if (ph) { const d = ph[0].replace(/\D/g, ''); out.phone = d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`; }
  out.name = field(/^(이름|성함)/).replace(/\s/g, '').match(/^[가-힣]{2,5}/)?.[0]
    ?? lines.map((l) => l.replace(/\s/g, '')).find((l) => /^[가-힣]{2,4}$/.test(l) && !posOf(l) && !/안녕|반갑|오른발|왼발|양발|환영|입니다/.test(l)) ?? '';
  const posLine = field(/포지션/) || lines.find((l) => !/[:：]/.test(l) && l.length <= 20 && posOf(l) && !/년생/.test(l)) || '';
  out.pos = posOf(posLine);
  out.foot = /양발/.test(text) ? '양발' : /왼발/.test(text) ? '왼발' : /오른발/.test(text) ? '오른발' : '';
  return out;
}

// ── 쓰기 ─────────────────────────────────────────────────────
const md = (ymd: string): string => { const [, m, d] = ymd.split('-').map(Number); return `${m}/${d}`; };
const won = (n: number): string => n.toLocaleString('ko-KR');

/** 저장된 팀을 단톡방에 적던 모양으로. */
export function teamsText(lineup: MatchTeam[]): string {
  const names = nameMapOf(lineup.flatMap((t) => t.members));
  const line = (t: MatchTeam) => t.members.map((m) => names.get(m.num != null ? playerKey(m.num) : m.name) ?? m.name).join(' / ');
  if (lineup.length === 1) return `[명단] ${lineup[0].members.length}명\n${line(lineup[0])}`;
  return lineup.map((t) => `[${VESTS.find((v) => v.key === t.vest)?.label ?? '팀'}] ${t.members.length}명\n${line(t)}`).join('\n\n');
}

/** 당번 가운데 그날 명단에 있는 사람. */
export const comingDuty = (m: Pick<Match, 'lineup'>, duty: string[]): string[] => {
  const come = new Set(m.lineup.flatMap((t) => t.members.map((x) => x.name)));
  return duty.filter((n) => n && n !== '-' && come.has(n));
};

export type Notice = { m: Match; today: string; duty: string[]; memo: string; link: string };
/** 전날 밤 올리던 「매치 전 공지」. */
export function noticeText({ m, today, duty, memo, link }: Notice): string {
  const days = Math.round((Date.parse(m.date) - Date.parse(today)) / 864e5);
  const when = days === 0 ? `오늘(${md(m.date)})` : days === 1 ? `내일(${md(m.date)})` : md(m.date);
  const who = duty.filter((n) => n && n !== '-'), come = comingDuty(m, who);
  const lines = [`*${[when, m.time, m.place].filter(Boolean).join(' ')}입니다${m.time || m.place ? '. 시간과 구장을 확인해 주세요' : ''}`];
  // 당번은 둘 중 한 명만 오면 된다. 오는 사람만 적고, 아무도 못 오면 당번에게 대신할 분을 구해 달라고 한다(대타는 당번 책임).
  if (who.length) lines.push(`*${Number(m.date.slice(5, 7))}월 음료 당번은 ${(come.length ? come : who).map((n) => `@${n}`).join(' ')} 입니다${come.length ? '' : `. ${who.length > 1 ? '두 분 다 ' : ''}불참이라 대신할 분을 구해 주세요`}`);
  for (const l of memo.split('\n').map((x) => x.trim()).filter(Boolean)) lines.push(`*${l.replace(/^\*\s*/, '')}`);
  return [m.opponent ? `[${md(m.date)} ${m.opponent}전]` : `[${md(m.date)} 매치 공지]`, m.lineup.length ? teamsText(m.lineup) : '', lines.join('\n'), link].filter(Boolean).join('\n\n');
}

export type Settle = { date: string; costs: { label: string; amount: number }[]; people: { key: string; name: string }[]; payer: string; account: string; guestsOut: boolean };
/** 한 사람 몫. 10원 아래는 버린다(단톡방에서 하던 대로). */
export const shareOf = (total: number, n: number): number => (n > 0 ? Math.floor(total / n / 10) * 10 : 0);
/** 정산 글. 낸 사람은 나누는 수에는 들어가고 아래 이름에서는 빠진다. */
export function settleText({ date, costs, people, payer, account, guestsOut }: Settle): string {
  const used = costs.filter((c) => c.amount > 0), total = used.reduce((n, c) => n + c.amount, 0);
  const head = `[${md(date)} ${used.map((c) => c.label).join('·')} 정산]${guestsOut ? ' 용병 제외' : ''} ${people.length}명`;
  const sum = used.length > 1 ? `${used.map((c) => `${c.label} ${won(c.amount)}원`).join(' + ')} = ${won(total)}원` : `${won(total)}원`;
  return [head, `${sum}\n1인당 ${won(shareOf(total, people.length))}원씩 보내고 이름 지워 주세요`, account.trim(), people.filter((p) => p.key !== payer).map((p) => p.name).join('\n')].filter(Boolean).join('\n\n');
}
/** 정산에 넣을 사람들 — 단톡방 이름으로. */
export function payersOf(m: Pick<Match, 'lineup'>): { key: string; name: string; guest: boolean }[] {
  const all = m.lineup.flatMap((t) => t.members), names = nameMapOf(all);
  return all.map((x, i) => ({ key: x.num != null ? playerKey(x.num) : `g${i}`, name: names.get(x.num != null ? playerKey(x.num) : x.name) ?? x.name, guest: x.num == null }));
}
export const videoText = (m: Match, link: string): string => `[${md(m.date)} ${m.opponent ? `${m.opponent}전` : '경기'} 영상]\n${link}`;

/** 피드백을 남긴 사람이 아직 로그인하지 않은 상대에게 보낼 글. 피드백은 적은 그대로 싣는다. */
export const sceneInviteText = (date: string, time: string, body: string, link: string): string => `[${md(date)} 경기 피드백]\n${time ? `${time}\n` : ''}${body.trim()}\n\n홈페이지에 카카오로 로그인하면 이 장면을 영상으로 볼 수 있습니다.\n이름을 고를 때 전화번호 뒤 4자리를 한 번 확인합니다.\n\n${link}`;

/** 새 팀원에게 보낼 선수 등록 안내. */
export const joinText = (link: string): string => `[WEEKLY FC 선수 등록]\n카카오로 로그인하고 이름, 연락처, 포지션을 적으면 바로 등록됩니다.\n처음 능력치도 직접 정합니다.\n\n${link}`;

/** 아직 로그인하지 않은 팀원에게 보낼 안내. ?login=1 이면 열자마자 로그인 창이 뜬다. */
export const inviteText = (link: string): string => `[홈페이지 로그인 안내]\n카카오로 로그인하고 이름을 고르면 내 팀, 받은 피드백, 참가 기록이 보입니다.\n이름을 고를 때 전화번호 뒤 4자리를 한 번 확인합니다.\n\n${link}`;
