import test from 'node:test';
import assert from 'node:assert/strict';
import { attendance, dutyMonths, monthly, myDuty, nextMonthOf, playedBy } from '../../src/react/home/model.ts';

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
test('attendance: 최근 경기의 해만, 한 경기에 한 번, 같은 횟수는 같은 등수', () => {
  const t = (...nums) => [{ vest: 'none', members: nums.map((num) => ({ num, name: '' })) }];
  const ps = [{ num: 1, name: '나' }, { num: 2, name: '가' }, { num: 3, name: '다' }];
  const a = attendance([{ date: '2027-01-09', lineup: [...t(1, 2, null), ...t(1)] }, { date: '2027-01-02', lineup: t(3) }, { date: '2027-01-03', lineup: [] }, { date: '2026-12-27', lineup: t(3) }], ps);
  assert.deepEqual([a.year, a.total], [2027, 2]);
  assert.deepEqual(a.rows.map((r) => [r.name, r.count, r.rank]), [['가', 1, 1], ['나', 1, 1], ['다', 1, 1]]);
  assert.equal(attendance([], ps), null);
});

test('myDuty: 이번 달부터 내 첫 봉사 달, 끝난 달은 건너뛴다', () => {
  const ps = ['가', '나', '다', '라', '마', '바'].map((n, i) => P(i + 1, n, 'MF', { rot: i + 1 }));
  const now = new Date(2026, 10, 15);   // 2026년 11월
  const nov = dutyMonths({ players: ps, rotation: [] }, now)[0];
  assert.equal(myDuty({ players: ps, rotation: [] }, nov.p1, now).month, 11);
  const later = myDuty({ players: ps, rotation: [{ ...nov, done: true }] }, nov.p1, now);
  assert.deepEqual([later.year, later.month], [2027, 2]);
  assert.equal(myDuty({ players: ps, rotation: [] }, '없는 사람', now), null);
});

test('playedBy·monthly: 라인업에 든 경기만, 라인업 없는 경기는 세지 않는다', () => {
  const L = (...nums) => [{ vest: 'none', members: nums.map((num) => ({ num, name: '' })) }];
  const ms = [{ date: '2026-12-26', lineup: L(7, 9) }, { date: '2026-12-19', lineup: L(9) }, { date: '2026-12-12', lineup: [] }, { date: '2025-12-06', lineup: L(7) }];
  assert.deepEqual(playedBy(ms, 7).map((m) => m.date), ['2026-12-26', '2025-12-06']);
  const r = monthly(ms, 7, 2026);
  assert.equal(r.length, 12);
  assert.deepEqual(r[11], { month: 12, count: 1, total: 2 });
  assert.deepEqual(r[0], { month: 1, count: 0, total: 0 });
});
