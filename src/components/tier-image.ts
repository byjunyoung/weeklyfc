// src/components/tier-image.ts — 티어표를 1080×1350 PNG 로. 칸(S~D)만 보이고 숫자는 그리지 않는다.
import { type Tier, tierRows, type TierKey } from '../lib/tier.ts';
import type { Player } from '../lib/types.ts';
import { IMG_H, IMG_W, INK, drawFace, drawHead, fit, font } from './share-image.ts';

const M = 64;
const TOP = 230;
const BOTTOM = IMG_H - 60;
const LABEL_W = 110;
const NAME_H = 40;
const ROW_GAP = 24;

export type TierSlot = { num: number; x: number; y: number; w: number };
export type TierLayout = { r: number; rows: Array<{ tier: Tier; y: number; h: number; slots: TierSlot[] }> };

/** 칸마다 한 줄 이상, 사람이 많으면 줄을 더 쓴다. 전부 들어가는 가장 큰 동그라미를 고른다. */
export function tierLayout(groups: Array<{ tier: Tier; players: Player[] }>): TierLayout {
  const availW = IMG_W - M * 2 - LABEL_W;
  for (let r = 48; r >= 16; r -= 2) {
    const slotW = Math.max(r * 2, 84) + 12;
    const perLine = Math.floor(availW / slotW);
    const lineH = r * 2 + NAME_H;
    const heights = groups.map((g) => Math.max(1, Math.ceil(g.players.length / perLine)) * lineH);
    if (heights.reduce((a, b) => a + b, 0) + ROW_GAP * (groups.length - 1) > BOTTOM - TOP) continue;
    let y = TOP;
    const rows = groups.map((g, i) => {
      const slots = g.players.map((p, k) => ({ num: p.num, w: slotW, x: M + LABEL_W + (k % perLine) * slotW, y: y + Math.floor(k / perLine) * lineH }));
      const row = { tier: g.tier, y, h: heights[i], slots };
      y += heights[i] + ROW_GAP;
      return row;
    });
    return { r, rows };
  }
  throw new Error('티어표가 이미지에 들어가지 않습니다');
}

export function drawTierImage(c: HTMLCanvasElement, players: Player[], key: TierKey, title: string, sub: string): void {
  c.width = IMG_W; c.height = IMG_H;
  const ctx = c.getContext('2d')!;
  drawHead(ctx, IMG_H, title, sub);
  const groups = tierRows(players, key);
  const byNum = new Map(players.map((p) => [p.num, p]));
  const lay = tierLayout(groups);
  lay.rows.forEach((row, i) => {
    if (i) { ctx.fillStyle = INK.line; ctx.fillRect(M, row.y - ROW_GAP / 2, IMG_W - M * 2, 2); }
    ctx.fillStyle = INK.fg; ctx.font = font(60, 700); ctx.textAlign = 'left';
    ctx.fillText(row.tier, M, row.y + lay.r + 22);
    for (const s of row.slots) {
      const p = byNum.get(s.num)!;
      drawFace(ctx, p, s.x + s.w / 2, s.y + lay.r, lay.r);
      ctx.fillStyle = INK.fg; ctx.font = font(24); ctx.textAlign = 'center';
      ctx.fillText(fit(ctx, p.name, s.w - 4), s.x + s.w / 2, s.y + lay.r * 2 + 28);
    }
  });
  ctx.textAlign = 'left';
}
