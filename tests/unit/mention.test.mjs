import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, tagParts, tagsIn, typingTag, untag } from '../../src/lib/mention.ts';

const P = ['김하나', '이두리', '박세찬', '최세찬', '김다섯'].map((name, i) => ({ num: i + 1, name }));
test('태그: 전체 이름과 한 명뿐인 이름만 알아보고, 조사가 붙어도 된다', () => {
  assert.deepEqual(tagsIn('@김하나 패스, @두리가 받음 @박세찬@김하나', P), { nums: [1, 2, 3], unknown: [] });
  assert.deepEqual(tagsIn('@세찬 여기', P), { nums: [], unknown: ['@세찬'] });
  assert.deepEqual(tagsIn('김하나 a@두리 @ 3시 @수비', P), { nums: [], unknown: ['@수비'] });
});
test('태그: 공개 대상에서 빼면 @만 지운다', () => assert.equal(untag('@김하나 @하나가 @이두리', 1, P), '김하나 하나가 @이두리'));
test('태그: 쓰는 중인 이름을 찾는다', () => {
  assert.deepEqual(typingTag('패스 @김ㅎ 끝', 6), { from: 3, q: '김' });
  assert.equal(typingTag('패스 @김 끝', 7), null);
  assert.equal(typingTag('a@', 2), null);
  assert.deepEqual(suggest('기', P, new Set([5])).map((p) => p.num), [5, 1]);
  assert.deepEqual(suggest('세', P, new Set()).map((p) => p.num), [3, 4]);
  assert.equal(suggest('', P, new Set(), 3).length, 3);
});
test('태그: 나눈 글을 이으면 원문이다', () => {
  const t = '앞 @하나가 @이두리 뒤', r = tagParts(t, [P[0]]);
  assert.equal(r.map((x) => x.text).join(''), t);
  assert.deepEqual(r.filter((x) => x.tag).map((x) => x.text), ['@하나']);
});
