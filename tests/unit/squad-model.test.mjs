import test from 'node:test';
import assert from 'node:assert/strict';
import { byOvr, nextFreeNum, nextFreeJersey } from '../../src/react/squad/model.ts';

const P = (num, name, over = {}) => ({ num, jersey: num, name, pos: 'MF', detail: '', foot: '', vest: null, note: '', pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70, rot: null, avatar: '', phone: '', ...over });

test('byOvr: OVR 내림차순, 같으면 번호 오름차순', () => {
  const rows = [P(9, '가', { pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70 }), P(3, '나', { pace: 90, dribble: 90, pass: 90, shoot: 90, defend: 90, stamina: 90 }), P(1, '다', { pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70 })];
  assert.deepEqual(byOvr(rows).map((p) => p.num), [3, 1, 9]);
});
test('nextFreeNum: 비어 있는 가장 작은 번호', () => {
  assert.equal(nextFreeNum([P(1, '가'), P(2, '나'), P(4, '다')]), 3);
  assert.equal(nextFreeNum([]), 1);
});

test('newPlayer — 능력치 0(배치 전), 봉사 순번은 맨 뒤', async () => {
  const { newPlayer } = await import('../../src/react/squad/model.ts');
  const p = newPlayer([P(1, 'a', { rot: 3 }), P(2, 'b', { rot: null })], { name: ' 새사람 ', jersey: 77, pos: 'FW', foot: '왼발' });
  assert.equal(p.name, '새사람');
  assert.equal(p.num, 3, '고유 번호는 남는 가장 작은 번호');
  assert.equal(p.jersey, 77, '등번호는 고른 값');
  assert.equal(p.rot, 4);
  assert.equal(p.pace + p.stamina, 0);
});

test('byOvr: 같은 종합이면 등번호(jersey) 순 — 고유 번호가 아니라', () => {
  const rows = [P(1, '가', { jersey: 30 }), P(2, '나', { jersey: 5 })];
  assert.deepEqual(byOvr(rows).map((p) => p.num), [2, 1]);
});
test('nextFreeJersey: 안 쓰는 가장 작은 등번호, 다 차면 null', () => {
  assert.equal(nextFreeJersey([P(1, '가', { jersey: 1 }), P(2, '나', { jersey: 3 })]), 2);
  assert.equal(nextFreeJersey([P(1, '가', { jersey: 2 })]), 1);
  assert.equal(nextFreeJersey(Array.from({ length: 99 }, (_, i) => P(i + 1, 'x', { jersey: 99 - i }))), null);
});
