// src/components/pitch-view.ts — 피치 그림과 자리 버튼 HTML. 문자열만 만든다(DOM 없음).
// 좌표계는 세로 하나만 둔다(포메이션·공유 이미지가 그걸 쓴다). 눕히는 건 화면 렌더 한 곳뿐이다.
import { esc } from '../lib/html.ts';
import type { PitchKind } from '../lib/formation.ts';
import { slotsOf, positionOf, type LineupState } from '../lib/lineup.ts';
import type { Player } from '../lib/types.ts';
import { faceHtml } from './face.ts';

/** 경기장 크기(미터). 그림·공유 이미지가 같은 단위를 쓴다. */
export const PITCH_DIM: Record<PitchKind, { w: number; h: number }> = { futsal: { w: 20, h: 40 }, soccer: { w: 68, h: 105 } };
export const PITCH_COLOR = { turf: '#2f7d4a', line: 'rgba(255, 255, 255, .6)' } as const;

const box = (x: number, y: number, w: number, h: number): string => `M${x} ${y}h${w}v${h}h${-w}z`;
const circle = (cx: number, cy: number, r: number): string => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;

/** 경기장 선 하나로 이은 SVG path(미터 단위, 세로). 화면 SVG 와 캔버스 Path2D 가 같이 쓴다. */
export function pitchPath(kind: PitchKind): string {
  if (kind === 'soccer') return [
    box(2, 2, 64, 101), 'M2 52.5h64', circle(34, 52.5, 9.15),
    box(13.84, 2, 40.32, 16.5), box(24.84, 2, 18.32, 5.5), box(13.84, 86.5, 40.32, 16.5), box(24.84, 97.5, 18.32, 5.5),
  ].join('');
  // 풋살 페널티 구역은 골대 기둥(3m)에서 뻗은 6m 사분원 둘을 잇는다. 바깥 테두리 안쪽(1m)에서 시작한다.
  return [
    box(1, 1, 18, 38), 'M1 20h18', circle(10, 20, 3),
    'M2.5 1a6 6 0 0 0 6 6h3a6 6 0 0 0 6 -6', 'M2.5 39a6 6 0 0 1 6 -6h3a6 6 0 0 1 6 6',
  ].join('');
}

/** 세로 정규 좌표 → 가로 정규 좌표(시계 반대 방향 90°, 왼쪽이 우리 골대). */
export const toLandscape = (x: number, y: number): [number, number] => [1 - y, x];
/** 가로 정규 좌표 → 세로 정규 좌표(끌어다 놓은 자리를 되돌릴 때). */
export const fromLandscape = (lx: number, ly: number): [number, number] => [ly, 1 - lx];

/** 화면에 실제로 그려지는 상자 비율. 가로면 규격의 가로·세로가 뒤집힌다. */
export const pitchBox = (kind: PitchKind, land: boolean): { w: number; h: number } => {
  const { w, h } = PITCH_DIM[kind];
  return land ? { w: h, h: w } : { w, h };
};

export function pitchLines(kind: PitchKind, land = false): string {
  const { w, h } = pitchBox(kind, land);
  const turn = land ? ` transform="translate(${w} 0) rotate(90)"` : '';
  return `<svg class="bd-lines" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${pitchPath(kind)}"${turn} fill="none" stroke="${PITCH_COLOR.line}" stroke-width="${PITCH_DIM[kind].w * 0.006}"/></svg>`;
}

/** 자리 버튼(.bd-slot, data-slot)과 바탕(data-pitch)은 Pitch.tsx 의 끌기·누르기가 찾는 이름이다. */
export function pitchHtml(s: LineupState, players: Player[], selected: number | null, land = false): string {
  const byNum = new Map(players.map((p) => [p.num, p]));
  const cards = slotsOf(s).map((slot, i) => {
    const [px, py] = positionOf(s, i);
    const [x, y] = land ? toLandscape(px, py) : [px, py];
    const at = `left:${(x * 100).toFixed(1)}%;top:${(y * 100).toFixed(1)}%`;
    const num = s.slots[i];
    const p = num != null ? byNum.get(num) : undefined;
    const sel = selected === i ? ' is-selected' : '';
    const label = esc(slot.label);
    if (!p) return `<button type="button" class="bd-slot bd-empty${sel}" style="${at}" data-slot="${i}" aria-label="${label} 빈 자리">${label}</button>`;
    // 자리에 안 맞는 선수는 테두리(is-oop)로 알려 준다.
    const oop = p.pos && p.pos !== slot.group ? ' is-oop' : '';
    const who = `${label} · ${esc(p.name)} (${esc(p.pos || '–')})`;
    return `<button type="button" class="bd-slot bd-card${sel}${oop}" style="${at}" data-slot="${i}" title="${who}" aria-label="${who}">${faceHtml(p)}<span class="bd-name">${esc(p.name)}</span></button>`;
  }).join('');
  const { w, h } = pitchBox(s.pitch, land);
  return `<div class="bd-pitch bd-${s.pitch}${land ? ' bd-land' : ''}" style="aspect-ratio:${w} / ${h}" data-pitch>${pitchLines(s.pitch, land)}${cards}</div>`;
}
