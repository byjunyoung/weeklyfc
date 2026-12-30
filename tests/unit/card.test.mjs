import test from 'node:test';
import assert from 'node:assert/strict';
import { tierByNum } from '../../src/lib/card.ts';

const P = (num, v, over = {}) => ({ num, jersey: num, name: `P${num}`, pos: 'MF', detail: '', foot: '오른발', vest: null, note: '',
  pace: v, dribble: v, pass: v, shoot: v, defend: v, stamina: v, rot: null, avatar: '', ...over });

test('tierByNum — 종합 순위 비율제 그대로, 숫자 없는 선수는 없다', () => {
  const ps = Array.from({ length: 10 }, (_, i) => P(i + 1, 90 - i));
  const m = tierByNum([...ps, P(99, 0)]);
  assert.equal(m.get(1), 'S'); assert.equal(m.get(2), 'A'); assert.equal(m.get(4), 'B'); assert.equal(m.get(10), 'D');
  assert.equal(m.has(99), false);
});
