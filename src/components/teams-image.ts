// src/components/teams-image.ts — 팀 나누기를 1080 폭 PNG 로. 높이는 내용만큼. 능력치 숫자는 그리지 않는다.
import { vestOf } from '../lib/matches.ts';
import type { MatchTeam, Player } from '../lib/types.ts';
import { IMG_W, INK, drawFace, drawHead, font } from './share-image.ts';

const M = 64;
const TOP = 240;
const HEAD_H = 64;
const LINE_H = 84;
const GAP = 36;
const R = 30;

export type TeamsChip = { name: string; num: number | null; x: number; y: number; w: number };
export type TeamsLayout = { rows: Array<{ vest: MatchTeam['vest']; y: number; chips: TeamsChip[] }>; height: number };

/** 이름이 폭에 차면 다음 줄로. 글자 폭은 부르는 쪽이 재서 준다(순수 계산을 지키려고). */
export function teamsLayout(lineup: MatchTeam[], textW: (text: string) => number): TeamsLayout {
  let y = TOP;
  const rows = lineup.map((t) => {
    let x = M, cy = y + HEAD_H;
    const chips = t.members.map((m) => {
      const name = m.num == null ? `${m.name} (용병)` : m.name;
      const w = (m.num == null ? 0 : R * 2 + 14) + textW(name) + 32;
      if (x > M && x + w > IMG_W - M) { x = M; cy += LINE_H; }
      const chip = { name, num: m.num, x, y: cy, w };
      x += w;
      return chip;
    });
    const row = { vest: t.vest, y, chips };
    y = cy + LINE_H + GAP;
    return row;
  });
  return { rows, height: Math.max(640, y + 20) };
}

export function drawTeamsImage(c: HTMLCanvasElement, lineup: MatchTeam[], players: Player[], title: string, sub: string): TeamsLayout {
  const ctx = c.getContext('2d')!;
  ctx.font = font(36, 500);
  const lay = teamsLayout(lineup, (t) => ctx.measureText(t).width);
  c.width = IMG_W; c.height = lay.height;
  drawHead(ctx, lay.height, title, sub);
  for (const row of lay.rows) {
    const vest = vestOf(row.vest);
    ctx.fillStyle = vest.color; ctx.beginPath(); ctx.arc(M + 14, row.y + 18, 14, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK.line; ctx.lineWidth = 2; ctx.stroke();
    ctx.textAlign = 'left'; ctx.fillStyle = INK.fg; ctx.font = font(36, 700); ctx.fillText(vest.label, M + 42, row.y + 31);
    const w = ctx.measureText(vest.label).width;
    ctx.fillStyle = INK.muted; ctx.font = font(30); ctx.fillText(`${row.chips.length}명`, M + 42 + w + 14, row.y + 30);
    for (const ch of row.chips) {
      let x = ch.x;
      if (ch.num != null) {
        const p = players.find((q) => q.num === ch.num);
        drawFace(ctx, p ?? { pos: '', jersey: ch.num }, x + R, ch.y + R, R);
        x += R * 2 + 14;
      }
      ctx.textAlign = 'left'; ctx.fillStyle = INK.fg; ctx.font = font(36, 500); ctx.fillText(ch.name, x, ch.y + R + 13);
    }
  }
  return lay;
}
