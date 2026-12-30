import test from 'node:test';
import assert from 'node:assert/strict';
import { dutyMonths, nextMonthOf } from '../../src/react/home/model.ts';

const P = (num, name, pos, over = {}) => ({ num, jersey: num, name, pos, detail: '', foot: '', vest: null, note: '', pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70, rot: null, avatar: '', phone: '', ...over });
const players = [P(7, '김민수', 'MF', { rot: 1 }), P(9, '박지훈', 'FW', { pace: 85, dribble: 80, shoot: 88, pass: 70, defend: 40, stamina: 75 }), P(3, '이서준', 'DF')];
const rotation = [{ year: 2026, month: 9, p1: '김민수', p2: '이서준', done: false }];
const data = { players, rotation };

test('nextMonthOf: 12월 다음은 다음 해 1월', () => {
  assert.deepEqual(nextMonthOf(2026, 9), { y: 2026, mo: 10 });
  assert.deepEqual(nextMonthOf(2026, 12), { y: 2027, mo: 1 });
});

test('dutyMonths: 이번 달과 다음 달, 저장된 값이 먼저', () => {
  const [cur, next] = dutyMonths(data, new Date(2026, 8, 15));
  assert.deepEqual([cur.month, cur.p1, cur.p2], [9, '김민수', '이서준']);
  assert.deepEqual([next.year, next.month], [2026, 10]);
});
test('dutyMonths: 12월에는 다음 해 1월을 보여준다', () => {
  const [, next] = dutyMonths(data, new Date(2026, 11, 30));
  assert.deepEqual([next.year, next.month], [2027, 1]);
});
