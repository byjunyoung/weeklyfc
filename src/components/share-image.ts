// src/components/share-image.ts — 공유 이미지의 공통 틀과 라인업 그림. 1080 폭 PNG 로 따로 그린다(화면 캡처가 아니다).
// 능력치 숫자는 그리지 않는다. 단톡방에 숫자가 도는 건 민감할 수 있다(2026-09-13 스펙 §5.1).
// 색은 고정이다. 받는 사람 기기가 어두운 화면이어도 카톡에는 같은 그림이 가야 한다.
import type { PitchKind } from '../lib/formation.ts';
import { slotsOf, positionOf, type LineupState } from '../lib/lineup.ts';
import type { Player } from '../lib/types.ts';
import { FACE_COLOR, faceKind } from './face.ts';
import { PITCH_DIM, PITCH_COLOR, pitchPath } from './pitch-view.ts';

export const IMG_W = 1080;
export const IMG_H = 1350;
export const INK = { bg: '#ffffff', fg: '#1b1b1b', muted: '#6a6a6a', line: '#e2e2e2', soft: '#f1f1f1' } as const;
const M = 64;
const PITCH_TOP = 224;
const PITCH_BOTTOM = 1226;

const FAMILY = '"Pretendard Variable", Pretendard, -apple-system, "Apple SD Gothic Neo", sans-serif';
export const font = (px: number, weight = 500): string => `${weight} ${px}px ${FAMILY}`;

/** 그리기 전에 글꼴을 불러 둔다. Pretendard 는 글자 묶음마다 파일이 나뉘어 있어 실제로 쓸 글자를 넘겨야 그 묶음이 온다. */
export async function ensureShareFonts(text: string): Promise<void> {
  try { await Promise.all([500, 700].map((w) => document.fonts.load(font(30, w), text))); } catch { /* 못 불러도 기기 글꼴로 그린다 */ }
}

export function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** 등번호 동그라미 — 화면의 Face 와 같은 모양. */
export function drawFace(ctx: CanvasRenderingContext2D, p: Pick<Player, 'pos' | 'jersey'>, cx: number, cy: number, r: number): void {
  const [bg, fg] = FACE_COLOR[faceKind(p.pos)];
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = fg; ctx.font = font(Math.round(r * 0.85), 700); ctx.textAlign = 'center';
  ctx.fillText(String(p.jersey), cx, cy + r * 0.3);
}

/** 바탕과 제목 두 줄. */
export function drawHead(ctx: CanvasRenderingContext2D, h: number, title: string, sub: string): void {
  ctx.fillStyle = INK.bg; ctx.fillRect(0, 0, IMG_W, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK.fg; ctx.font = font(60, 700); ctx.fillText(fit(ctx, title, IMG_W - M * 2), M, 130);
  ctx.fillStyle = INK.muted; ctx.font = font(32); ctx.fillText(fit(ctx, sub, IMG_W - M * 2), M, 184);
}

/** 자리 하나가 차지하는 네모(동그라미 + 이름). 그리는 쪽과 검사하는 쪽이 같은 계산을 본다.
 *  프리셋의 가장 좁은 가로 간격이 0.20 이라 폭은 그보다 작아야 겹치지 않는다. */
export function lineupLayout(s: LineupState): { pw: number; ph: number; boxes: Array<{ x: number; y: number; w: number; h: number }> } {
  const { w, h } = PITCH_DIM[s.pitch];
  const ph = PITCH_BOTTOM - PITCH_TOP;
  const pw = Math.min(IMG_W - M * 2, ph * (w / h));
  const bw = Math.round(pw * 0.19), bh = Math.round(bw * 0.62) + 40;
  const boxes = slotsOf(s).map((_slot, i) => {
    const [nx, ny] = positionOf(s, i);
    return { x: nx * pw - bw / 2, y: ny * ph - bh / 2, w: bw, h: bh };
  });
  return { pw, ph, boxes };
}

function drawPitch(ctx: CanvasRenderingContext2D, kind: PitchKind, pw: number, ph: number): void {
  const { w, h } = PITCH_DIM[kind];
  ctx.fillStyle = PITCH_COLOR.turf; ctx.fillRect(0, 0, pw, ph);
  ctx.save(); ctx.scale(pw / w, ph / h);
  ctx.strokeStyle = PITCH_COLOR.line; ctx.lineWidth = w * 0.006; ctx.stroke(new Path2D(pitchPath(kind)));
  ctx.restore();
}

export function drawLineupImage(c: HTMLCanvasElement, s: LineupState, players: Player[], title: string): void {
  c.width = IMG_W; c.height = IMG_H;
  const ctx = c.getContext('2d')!;
  drawHead(ctx, IMG_H, title, `WEEKLY FC, ${s.shape}`);
  const { pw, ph, boxes } = lineupLayout(s);
  const byNum = new Map(players.map((p) => [p.num, p]));
  ctx.save();
  ctx.translate((IMG_W - pw) / 2, PITCH_TOP);
  ctx.beginPath(); ctx.rect(0, 0, pw, ph); ctx.clip();
  drawPitch(ctx, s.pitch, pw, ph);
  slotsOf(s).forEach((slot, i) => {
    const b = boxes[i], cx = b.x + b.w / 2, r = (b.h - 40) / 2;
    const num = s.slots[i];
    const p = num != null ? byNum.get(num) : undefined;
    if (!p) {
      ctx.strokeStyle = PITCH_COLOR.line; ctx.lineWidth = 3; ctx.setLineDash([8, 8]);
      ctx.beginPath(); ctx.arc(cx, b.y + r, r - 2, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffffff'; ctx.font = font(24); ctx.textAlign = 'center'; ctx.fillText(slot.label, cx, b.y + r + 8);
      return;
    }
    drawFace(ctx, p, cx, b.y + r, r);
    ctx.font = font(30, 700); ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
    ctx.fillText(fit(ctx, p.name, b.w), cx, b.y + b.h - 6);
  });
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = INK.muted; ctx.font = font(24); ctx.fillText('byjunyoung.github.io/weekly-fc', M, 1300);
}
