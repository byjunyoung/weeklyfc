// 호출을 받아 적는 가짜 2d 컨텍스트. 실제 렌더 없이 "무엇을 어디에 그렸나"만 본다.
export function fakeCanvas() {
  const rects = [], texts = [], circles = [];
  let font = '', fillStyle = '', textAlign = 'left', arc = null;
  const ctx = {
    get font() { return font; }, set font(v) { font = v; },
    get fillStyle() { return fillStyle; }, set fillStyle(v) { fillStyle = v; },
    get textAlign() { return textAlign; }, set textAlign(v) { textAlign = v; },
    fillRect: (x, y, w, h) => rects.push({ x, y, w, h, fill: fillStyle }),
    beginPath() { arc = null; }, arc: (x, y, r) => { arc = { x, y, r }; },
    fill() { if (arc) circles.push({ ...arc, fill: fillStyle }); },
    fillText: (t, x, y) => texts.push({ t: String(t), x, y, font, align: textAlign }),
    measureText: (t) => ({ width: [...String(t)].length * (Number(/(\d+)px/.exec(font)?.[1]) || 10) }),
    save() {}, restore() {}, translate() {}, scale() {}, rect() {}, clip() {}, stroke() {}, setLineDash() {},
  };
  globalThis.Path2D ??= class { constructor(d) { this.d = d; } };
  return { canvas: { width: 0, height: 0, getContext: () => ctx }, rects, texts, circles };
}
export const overlap = (a, b, eps = 1e-6) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > eps && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > eps;
