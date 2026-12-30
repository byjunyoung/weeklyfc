import test from 'node:test';
import assert from 'node:assert/strict';
import { drawTierImage, tierLayout } from '../../src/components/tier-image.ts';
import { IMG_W, IMG_H } from '../../src/components/share-image.ts';
import { tierRows } from '../../src/lib/tier.ts';
import { fakeCanvas, overlap } from '../helpers/fake-canvas.mjs';

const P = (num, s, extra = {}) => ({ num, jersey: num, name: `선수${num}`, pos: '', detail: '', foot: '', vest: null, note: '',
  pace: s, dribble: s, pass: s, shoot: s, defend: s, stamina: s, rot: null, avatar: '', ...extra });
const draw = (players) => { const f = fakeCanvas(); drawTierImage(f.canvas, players, 'ovr', 'WEEKLY FC 티어', '종합 기준'); return f; };

test('선수마다 이름과 등번호가 한 번씩, 능력치 숫자는 안 찍는다', () => {
  const team = Array.from({ length: 30 }, (_, i) => P(i + 1, 60 + i));
  const t = draw(team).texts.map((x) => x.t);
  for (const p of team) { assert.equal(t.filter((x) => x === p.name).length, 1, p.name); assert.equal(t.filter((x) => x === String(p.jersey)).length, 1); }
  for (let v = 60; v < 90; v++) assert.ok(!t.includes(String(v)), `능력치 ${v}`);
});
test('S~D 다섯 글자가 찍힌다(빈 칸도 줄은 남는다)', () => {
  const t = draw([P(1, 90), P(2, 50)]).texts.map((x) => x.t);
  for (const k of ['S', 'A', 'B', 'C', 'D']) assert.ok(t.includes(k), k);
});
test('배치 — 한 칸에 몰려도 30·40·60명 모두 캔버스 안, 서로 안 겹친다', () => {
  for (const n of [30, 40, 60]) for (const v of [() => 72, (i) => 35 + i]) {
    const { r, rows } = tierLayout(tierRows(Array.from({ length: n }, (_, i) => P(i + 1, v(i))), 'ovr'));
    const slots = rows.flatMap((x) => x.slots).map((s) => ({ ...s, h: r * 2 + 36 }));
    assert.equal(slots.length, n);
    for (const s of slots) assert.ok(s.x >= 0 && s.x + s.w <= IMG_W && s.y + s.h <= IMG_H - 40, `${n}명 ${JSON.stringify(s)}`);
    slots.forEach((a, i) => slots.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.num} × ${b.num}`)));
  }
});
