// 피드백 글 속의 @이름. 태그한 피드백은 그 사람에게만 보이므로(2026-12-30 사용자 결정) 누구인지 확실할 때만 태그로 본다.
import type { Player } from './types.ts';
type Named = Pick<Player, 'num' | 'name'>;

const TAG = /(?<![A-Za-z0-9])@([가-힣]+)/g;
const given = (name: string): string => name.slice(1);
// 「기」를 치는 중에도 「김」이 나오게 자모로 풀어 견준다.
const jamo = (s: string): string => s.normalize('NFD');

/** 태그 뒤에는 「@김하나가」처럼 조사가 붙을 수 있어 앞부분만 맞춘다. 성을 뺀 이름은 한 명뿐일 때만. */
function whoIs(word: string, players: Named[]): { p: Named; len: number } | null {
  const full = players.find((p) => word.startsWith(p.name));
  if (full) return { p: full, len: full.name.length };
  const near = players.filter((p) => given(p.name).length > 1 && word.startsWith(given(p.name)));
  return near.length === 1 ? { p: near[0], len: given(near[0].name).length } : null;
}

/** 글에서 태그한 선수들과, 누구인지 알 수 없는 태그. */
export function tagsIn(text: string, players: Named[]): { nums: number[]; unknown: string[] } {
  const nums = new Set<number>(), unknown = new Set<string>();
  for (const m of text.matchAll(TAG)) { const hit = whoIs(m[1], players); if (hit) nums.add(hit.p.num); else unknown.add(m[0]); }
  return { nums: [...nums], unknown: [...unknown] };
}
/** 공개 대상에서 뺀 선수의 @만 지운다. 이름은 글에 남긴다. */
export const untag = (text: string, num: number, players: Named[]): string =>
  text.replace(TAG, (all, word: string) => (whoIs(word, players)?.p.num === num ? word : all));

/** 커서 바로 앞에서 쓰고 있는 태그. from 은 @ 의 자리. */
export function typingTag(text: string, caret: number): { from: number; q: string } | null {
  const m = text.slice(0, caret).match(/(?<![A-Za-z0-9])@([가-힣ㄱ-ㅎㅏ-ㅣ]*)$/);
  return m ? { from: caret - m[0].length, q: m[1].replace(/[ㄱ-ㅎㅏ-ㅣ]+$/, '') } : null;
}
/** 이름 앞이나 성 뒤부터 맞는 선수. 그 경기에 뛴 사람이 먼저다. */
export function suggest<P extends Named>(q: string, players: P[], played: Set<number | null>, max = 6): P[] {
  const k = jamo(q);
  return players.filter((p) => jamo(p.name).startsWith(k) || jamo(given(p.name)).startsWith(k))
    .sort((a, b) => Number(played.has(b.num)) - Number(played.has(a.num)) || a.name.localeCompare(b.name, 'ko')).slice(0, max);
}
/** 화면에서 태그만 굵게 보이려고 나눈다. 이어 붙이면 원문 그대로다. */
export function tagParts(text: string, who: Named[]): { text: string; tag: boolean }[] {
  const out: { text: string; tag: boolean }[] = [];
  let i = 0;
  for (const m of text.matchAll(TAG)) {
    const hit = whoIs(m[1], who);
    if (!hit) continue;
    if (m.index > i) out.push({ text: text.slice(i, m.index), tag: false });
    i = m.index + 1 + hit.len;
    out.push({ text: text.slice(m.index, i), tag: true });
  }
  if (i < text.length) out.push({ text: text.slice(i), tag: false });
  return out;
}
