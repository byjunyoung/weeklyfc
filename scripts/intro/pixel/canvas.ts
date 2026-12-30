// 인트로 영상용 도트 캔버스 도우미. 2026-12-30 포털이 도트를 걷어내면서 사이트(share-image.ts)에서 떼어 왔다.
import type { avatarPixels } from './avatar.ts';

/** 캔버스에서 쓰는 갈무리 크기(전부 10의 배수). ShareModal 이 그리기 전에 이 목록을 불러 둔다. */
export const PIXEL_SIZES = [20, 30, 60] as const;
const PIXEL_FAMILY = 'Galmuri9';

/** 갈무리를 **실제로 쓸 크기마다** 불러온다. `document.fonts.ready` 만으로는 부족하다 —
 *  그건 이미 불러오는 중인 글꼴만 기다리고, 캔버스의 `ctx.font` 지정은 로드를 유발하지 않는다.
 *  안 기다리면 첫 진입에서 대체 글꼴로 굳은 이미지가 나온다. */
export async function ensureShareFonts(): Promise<void> {
  try {
    await Promise.all(PIXEL_SIZES.map((px) => document.fonts.load(`400 ${px}px ${PIXEL_FAMILY}`)));
    await document.fonts.ready;
  } catch { /* 글꼴을 못 불러도 대체 글꼴로 그리는 편이 낫다 */ }
}

export const tok = (name: string, fallback: string): string => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
export const pixelFont = (px: number): string => `400 ${px}px ${PIXEL_FAMILY}, sans-serif`;

export function fit(ctx: CanvasRenderingContext2D, text: string, maxW: number): string {
  if (ctx.measureText(text).width <= maxW) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxW) s = s.slice(0, -1);
  return `${s}…`;
}

/** 아바타 한 장 — 24×32 픽셀맵을 그대로 칸칸이 찍는다. 가로로 이어진 같은 칸은 한 번에 묶는다. */
export function drawAvatar(ctx: CanvasRenderingContext2D, spec: ReturnType<typeof avatarPixels>, x: number, y: number, cell: number, fallbackLabel: number): void {
  if (!spec) {
    // 코드가 깨진 선수 — 화면(avatarSvg)이 번호로 폴백하듯 여기서도 번호를 적는다.
    ctx.save();
    ctx.fillStyle = '#9da4af'; ctx.font = pixelFont(20); ctx.textAlign = 'center';
    ctx.fillText(String(fallbackLabel), x + (24 * cell) / 2, y + (32 * cell) / 2 + 7);
    ctx.restore();
    return;
  }
  for (let row = 0; row < spec.h; row++) {
    let col = 0;
    while (col < spec.w) {
      const ch = spec.map[row][col];
      if (ch === '.') { col += 1; continue; }
      let len = 1;
      while (col + len < spec.w && spec.map[row][col + len] === ch) len += 1;
      ctx.fillStyle = spec.palette[ch];
      ctx.fillRect(x + col * cell, y + row * cell, len * cell, cell);
      col += len;
    }
  }
}
