// 라인업 공유 이미지. 가짜 컨텍스트로 실제로 그려 보고 나온 글자·자리를 검사한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawLineupImage, ensureShareFonts, lineupLayout, IMG_W, IMG_H } from '../../src/components/share-image.ts';
import { SHAPES, MIN_COUNT, MAX_COUNT } from '../../src/lib/formation.ts';
import { initial, setCount, setShape, setPitch, place } from '../../src/lib/lineup.ts';
import { ovr } from '../../src/lib/stats.ts';
import { fakeCanvas, overlap } from '../helpers/fake-canvas.mjs';

const P = (num, name, pos, s = 70) => ({ num, jersey: num, name, pos, detail: '', foot: '', vest: null, note: '',
  pace: s, dribble: s, pass: s, shoot: s, defend: s, stamina: s, rot: null, avatar: '', phone: '' });
const ROSTER = Array.from({ length: 11 }, (_, i) => P(i + 1, `선수${'가나다라마바사아자차카'[i]}`, ['GK', 'DF', 'MF', 'FW'][i % 4], 60 + i * 3));
const filled = (n, shape, kind) => {
  let st = setPitch(setShape(setCount(initial(n), n), shape), kind);
  ROSTER.slice(0, n).forEach((p, i) => { st = place(st, i, p.num); });
  return st;
};
const draw = (st) => { const f = fakeCanvas(); drawLineupImage(f.canvas, st, ROSTER, '9/26 (토) 라인업'); return f; };

test('선수마다 등번호와 이름이 한 번씩, 능력치 숫자는 안 찍는다(2026-09-13 결정)', () => {
  const { texts } = draw(filled(11, '4-3-3', 'soccer'));
  const t = texts.map((x) => x.t);
  for (const p of ROSTER) {
    assert.equal(t.filter((x) => x === p.name).length, 1, p.name);
    assert.equal(t.filter((x) => x === String(p.jersey)).length, 1, `등번호 ${p.jersey}`);
    assert.ok(!t.includes(String(ovr(p))), `OVR ${ovr(p)} 가 찍혔다`);
  }
});
test('자리 네모가 서로 겹치지도, 피치 밖으로 나가지도 않는다 — 모든 인원 × 모든 모양 × 두 코트', () => {
  for (let n = MIN_COUNT; n <= MAX_COUNT; n++) for (const shape of SHAPES[n]) for (const kind of ['soccer', 'futsal']) {
    const at = `${kind} ${n}인 ${shape}`;
    const { pw, ph, boxes } = lineupLayout(filled(n, shape, kind));
    assert.equal(boxes.length, n, at);
    for (const b of boxes) assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.w <= pw && b.y + b.h <= ph, `${at}: ${JSON.stringify(b)} / ${pw}×${ph}`);
    boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${at}: 자리가 겹친다`)));
  }
});
test('ensureShareFonts — 그릴 글자를 넘겨 그 글자 묶음을 받아 둔다', async () => {
  const asked = [], prev = globalThis.document;
  globalThis.document = { fonts: { load: async (spec, text) => { asked.push([spec, text]); } } };
  try { await ensureShareFonts('선수가'); } finally { globalThis.document = prev; }
  assert.deepEqual(asked.map((a) => a[1]), ['선수가', '선수가']);
  for (const w of ['500', '700']) assert.ok(asked.some((a) => a[0].startsWith(w)), w);
});
test('이미지 크기는 4:5 (카톡·인스타 피드 비율)', () => assert.equal(IMG_W / IMG_H, 4 / 5));
