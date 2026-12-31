import test from 'node:test';
import assert from 'node:assert/strict';
import { nextMatch, nextPlan, todos } from '../../src/lib/adminTodo.ts';
const P = (num, name, v = 70) => ({ num, jersey: num, name, pos: '', detail: '', foot: '', vest: null, note: '', pace: v, dribble: v, pass: v, shoot: v, defend: v, stamina: v, rot: null, avatar: '' });
const M = (id, date, o = {}) => ({ id, date, video: 'https://youtu.be/abcdefghijk', opponent: '', scoreUs: null, scoreThem: null, lineup: [{ vest: 'none', members: [{ num: 1, name: '가' }] }], ...o });
test('다음 경기는 오늘을 포함해 가장 가까운 것', () => {
  const l = [M(1, '2027-01-09'), M(2, '2027-01-02'), M(3, '2026-12-27')];
  assert.equal(nextMatch(l, '2027-01-02').id, 2); assert.equal(nextMatch(l, '2027-01-03').id, 1); assert.equal(nextMatch(l, '2027-01-10'), null);
});
test('치른 경기의 빈 곳만 할 일이 된다', () => {
  const data = { players: [P(1, '가'), P(2, '나', 0)], matches: [M(1, '2027-01-09', { video: '' }), M(2, '2027-01-02', { video: '' }), M(3, '2026-12-27', { opponent: '상대', lineup: [] }), M(4, '2026-11-01', { video: '', lineup: [] })] };
  const t = Object.fromEntries(todos(data, '2027-01-03', new Set([1])).map((x) => [x.key, x.items]));
  assert.deepEqual(t.video, [{ label: '1/2', to: '/matches/scenes/?id=2' }]);
  assert.deepEqual(t.score, [{ label: '26/12/27', to: '/matches/scenes/?id=3' }]);
  assert.deepEqual(t.lineup, [{ label: '26/12/27', to: '/matches/new/?edit=3' }]);
  assert.deepEqual(t.place, [{ label: '나', to: '/squad/place/?num=2' }]); assert.deepEqual(t.phone, [{ label: '나', to: '/squad/2/' }]);
  assert.deepEqual(todos({ players: [P(1, '가')], matches: [M(3, '2026-12-27')] }, '2027-01-03', null), []);
});
test('캘린더 일정은 저장된 경기보다 앞설 때만 다음 경기가 된다', () => {
  const s = [{ date: '2027-01-09', time: '11시', place: '가' }, { date: '2027-01-02', time: '10시', place: '나' }];
  assert.equal(nextPlan({ matches: [], schedule: s }, '2027-01-01').date, '2027-01-02');
  assert.equal(nextPlan({ matches: [M(1, '2027-01-02')], schedule: s }, '2027-01-01'), null);
  assert.equal(nextPlan({ matches: [M(1, '2027-01-02')], schedule: s }, '2027-01-03').date, '2027-01-09');
  assert.equal(nextPlan({ matches: [] }, '2027-01-01'), null);
});
