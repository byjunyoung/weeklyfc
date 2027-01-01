import test from 'node:test';
import assert from 'node:assert/strict';
import { esc, fmtDate, fmtWon, linkParts, monthLabel, seoulToday } from '../../src/lib/html.ts';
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
