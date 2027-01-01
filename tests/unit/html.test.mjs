import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, fmtDate, fmtWon, linkParts, monthLabel, postParts, seoulToday } from '../../src/lib/html.ts';
test('esc', () => assert.equal(esc('<a href="x">&</a>'), '&lt;a href=&quot;x&quot;&gt;&amp;&lt;/a&gt;'));
test('fmtDate는 요일을 붙인다', () => assert.equal(fmtDate('2026-09-05'), '2026.09.05 (토)'));
test('fmtDate는 이상한 값은 그대로', () => assert.equal(fmtDate(''), ''));
test('fmtWon', () => assert.equal(fmtWon(30000), '30,000원'));
test('monthLabel', () => assert.equal(monthLabel(2026, 9), '2026년 9월'));
test('seoulToday는 YYYY-MM-DD 형식이다', () => assert.match(seoulToday(), /^\d{4}-\d{2}-\d{2}$/));

test('linkParts: http 주소만 링크, 끝 문장 부호는 뺀다', () => {
  assert.deepEqual(linkParts('여기(https://a.kr/b?c=1). 끝'), [{ text: '여기(' }, { text: 'https://a.kr/b?c=1', url: 'https://a.kr/b?c=1' }, { text: '). 끝' }]);
  assert.deepEqual(linkParts('javascript:alert(1) 글'), [{ text: 'javascript:alert(1) 글' }]);
  assert.deepEqual(linkParts(''), []);
});

test('postParts: 이 사이트 그림 주소만 적힌 줄은 이미지 묶음', () => {
  const u = (n) => `https://byjunyoung.github.io/weeklyfc/usage/${n}.webp`;
  assert.deepEqual(postParts(`안내\n\n${u(1)}\n${u(2)}\n\n끝\n둘째`), [{ text: '안내' }, { images: ['/weeklyfc/usage/1.webp', '/weeklyfc/usage/2.webp'] }, { text: '끝\n둘째' }]);
  assert.deepEqual(postParts('https://evil.kr/a.png'), [{ text: 'https://evil.kr/a.png' }]);
  assert.deepEqual(postParts(`보기 ${u(1)}`), [{ text: `보기 ${u(1)}` }]);
});
