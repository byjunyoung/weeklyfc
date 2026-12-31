import test from 'node:test';
import assert from 'node:assert/strict';
import { guessPlayer, meLabel, pickOrder } from '../../src/react/shell/labels.ts';

const P = (num, name, jersey = num) => ({ num, jersey, name });
test('meLabel: 고른 번호의 이름, 없거나 명단에 없으면 "이름"', () => {
  assert.equal(meLabel([P(7, '김'), P(9, '박')], 9), '박');
  assert.equal(meLabel([P(7, '김')], 3), '이름');
  assert.equal(meLabel([], null), '이름');
});
test('pickOrder 는 번호순이고 원본을 바꾸지 않는다', () => {
  const src = [P(9, '박'), P(2, '이'), P(7, '김')];
  assert.deepEqual(pickOrder(src).map((p) => p.num), [2, 7, 9]);
  assert.deepEqual(src.map((p) => p.num), [9, 2, 7]);
});
test('pickOrder 는 보이는 번호(jersey) 순 — 고유 번호가 아니다', () => {
  const src = [P(1, '가', 40), P(2, '나', 7), P(3, '다', 22)];
  assert.deepEqual(pickOrder(src).map((p) => p.name), ['나', '다', '가']);
});
test('guessPlayer — 카톡 이름으로 한 명만 맞을 때만 짚는다', () => {
  const P = [{ num: 1, name: '김가람' }, { num: 2, name: '이나래' }, { num: 3, name: '박나래' }, { num: 4, name: '최별' }];
  assert.equal(guessPlayer(P, [], '가람'), 1);
  assert.equal(guessPlayer(P, [], '김가람 ⚽️'), 1);
  assert.equal(guessPlayer(P, [], '나래'), null);
  assert.equal(guessPlayer(P, [], '이나래'), 2);
  assert.equal(guessPlayer(P, [1], '가람'), null);
  assert.equal(guessPlayer(P, [], '별'), null);
  assert.equal(guessPlayer(P, [], 'Garam'), null);
});
