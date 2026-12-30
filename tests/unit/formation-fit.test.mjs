// 라인업 화면에서 자리끼리 겹치거나 피치 밖으로 잘리지 않는지. 모든 인원 × 모든 모양을 계산으로 검사한다.
// 크기는 app.css 선언에서 읽는다. 손으로 적어 두면 CSS 만 바뀌었을 때 아무도 못 잡는다(2026-09-22 교훈).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHAPES, MIN_COUNT, MAX_COUNT, slotsFor } from '../../src/lib/formation.ts';
import { overlap } from '../helpers/fake-canvas.mjs';

const css = readFileSync(new URL('../../src/styles/app.css', import.meta.url), 'utf8');
const pick = (re) => { const m = css.match(re); assert.ok(m, `app.css 에서 못 찾음: ${re}`); return m.slice(1).map(Number); };
const [pct, min, max] = pick(/\.bd-slot \{[^}]*?width: (\d+)%; min-width: (\d+)px; max-width: (\d+)px/);
const [face] = pick(/\.bd-slot \.face \{ width: (\d+)px/);
const [nameSize, nameLine] = pick(/\.bd-name \{[^}]*?font-size: (\d+)px; line-height: ([\d.]+)/);
const [soccerCap] = pick(/\.bd-pitch \{[^}]*?max-width: min\(100%, (\d+)px\)/);
const [futsalCap] = pick(/\.bd-futsal:not\(\.bd-land\) \{ max-width: min\(100%, (\d+)px\)/);
const H = face + 2 + nameSize * nameLine;
const boxes = (n, shape, w, h, land) => {
  const sw = Math.min(max, Math.max(min, w * pct / 100));
  return slotsFor(n, shape).map((s) => { const [x, y] = land ? [1 - s.y, s.x] : [s.x, s.y]; return { x: x * w - sw / 2, y: y * h - H / 2, w: sw, h: H, label: s.label }; });
};
const cases = [];
for (const vw of [320, 344, 360, 390, 430, 768]) {
  const s = Math.min(vw - 32, soccerCap), f = Math.min(vw - 32, futsalCap);
  cases.push([`축구 ${vw}`, s, s * 105 / 68, false], [`풋살 ${vw}`, f, f * 2, false]);
}
for (const vw of [1100, 1232]) { const w = (Math.min(1200, vw) - 48) * 0.6; cases.push([`가로 축구 ${vw}`, w, w * 68 / 105, true], [`가로 풋살 ${vw}`, w, w / 2, true]); }

test('모든 폭 × 인원 × 모양에서 자리가 안 겹치고 피치 밖으로 안 잘린다', () => {
  for (const [name, w, h, land] of cases) for (let n = MIN_COUNT; n <= MAX_COUNT; n++) for (const shape of SHAPES[n]) {
    const bs = boxes(n, shape, w, h, land);
    for (const b of bs) assert.ok(b.x >= -0.5 && b.y >= -0.5 && b.x + b.w <= w + 0.5 && b.y + b.h <= h + 0.5, `${name} ${n}인 ${shape} ${b.label} 이 잘린다`);
    bs.forEach((a, i) => bs.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${name} ${n}인 ${shape}: ${a.label} 과 ${b.label} 이 겹친다`)));
  }
});
test('모양 문자열과 실제 자리 수가 맞고, 같은 인원 안에서 이름이 겹치지 않는다', () => {
  for (let n = MIN_COUNT; n <= MAX_COUNT; n++) {
    assert.equal(new Set(SHAPES[n]).size, SHAPES[n].length);
    for (const shape of SHAPES[n]) {
      assert.equal(shape.split('-').reduce((a, b) => a + Number(b), 0) + 1, n, shape);
      assert.equal(slotsFor(n, shape).length, n, shape);
    }
  }
});
