import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKS, clipOf, formatTime, gotUrl, markOf, momentOf, overLength, scopeNote, parseMemo, parseTime, passedEnd, readLabel, readNote, splitBody, timeParts, videoId } from '../../src/lib/scenes.ts';

const one = (s) => { const r = parseMemo(s); assert.equal(r.length, 1, s); return r[0]; };

test('시간 읽기 — 여러 가지로 적어도 같은 초가 된다', () => {
  for (const s of ['15:40 설명', '- 15:40 설명', '3. 15:40 설명', '3) 15:40 설명', '[15:40] 설명', '(15:40) 설명', '15:40 - 설명', '15:40: 설명', '15분 40초 설명', '15분40초 설명', '0:15:40 설명', '15:40쯤 설명', '• 15:40  설명', 'https://youtu.be/abcdefghijk?t=940 설명', 'https://www.youtube.com/watch?v=abcdefghijk&t=15m40s 설명'])
    assert.deepEqual(one(s), { start: 940, end: null, body: '설명' }, s);
  assert.equal(one('1:03:12 설명').start, 3792);
  assert.equal(one('1시간 3분 12초 설명').start, 3792);
  assert.equal(one('75:10 설명').start, 4510);
});
test('구간 — 끝 시간이 있으면 읽고, 거꾸로면 버린다', () => {
  for (const s of ['15:40-16:05 설명', '15:40 ~ 16:05 설명', '[15:40–16:05] 설명']) assert.deepEqual(one(s), { start: 940, end: 965, body: '설명' }, s);
  assert.equal(one('16:05-15:40 설명').end, null);
});
test('원문은 그대로 둔다', () => {
  assert.equal(one('15:40 아 여기 공만 보다가 ㅋㅋ 3:2로 지고 있었음').body, '아 여기 공만 보다가 ㅋㅋ 3:2로 지고 있었음');
  assert.equal(one('15:40 2명 사이로 패스').body, '2명 사이로 패스');
});
test('이어지는 줄은 설명, 빈 줄 뒤 시간 없는 글은 따로 남긴다', () => {
  assert.deepEqual(parseMemo('12/27 경기\n\n03:12 돌파\n왼쪽이 비었다\n\n15:40\n\n뒷공간 놓침\n\n총평: 좋았다'), [
    { start: null, end: null, body: '12/27 경기' }, { start: 192, end: null, body: '돌파\n왼쪽이 비었다' },
    { start: 940, end: null, body: '뒷공간 놓침' }, { start: null, end: null, body: '총평: 좋았다' }]);
  assert.equal(one('15:40').body, '피드백');
  assert.deepEqual(parseMemo('  \n\r\n '), []);
});
test('시간이 아닌 숫자는 시간으로 읽지 않는다', () => {
  for (const s of ['3:2로 이김', '15:75 이상한 시간', '12월 27일', '2명이 붙음']) assert.equal(one(s).start, null, s);
  assert.equal(parseTime('1:75:10'), null);
});
test('트는 구간·시간 표시·영상 번호', () => {
  assert.deepEqual(clipOf({ start: 940, end: null }), { from: 937, to: 955 });
  assert.deepEqual(clipOf({ start: 1, end: 9 }), { from: 0, to: 9 });
  assert.equal(clipOf({ start: null, end: null }), null);
  assert.deepEqual([192, 3792, 0].map(formatTime), ['03:12', '1:03:12', '00:00']);
  for (const u of ['https://youtu.be/abcdefghi-k', 'https://www.youtube.com/watch?v=abcdefghi-k&t=3s', 'https://youtube.com/live/abcdefghi-k?si=x']) assert.equal(videoId(u), 'abcdefghi-k');
  assert.equal(videoId('https://example.com'), null);
  assert.deepEqual(splitBody('제목\n설명 1\n설명 2'), { title: '제목', text: '설명 1\n설명 2' });
});
test('구간 끝 — 이어서 지나면 멈추고, 손으로 건너뛰면 그대로 둔다', () => {
  assert.equal(passedEnd(954.8, 955.1, 955), true);
  assert.equal(passedEnd(940, 1200, 955), false);
  assert.equal(passedEnd(956, 957, 955), false);
});
test('실제 피드백에 나온 표기', () => {
  assert.deepEqual(one('1시간05분27초~06분00초 이동하면서 받기'), { start: 3927, end: 3960, body: '이동하면서 받기' });
  assert.deepEqual(one('☆21분56초 광고하지 말 것'), { start: 1316, end: null, body: '광고하지 말 것' });
  assert.deepEqual(one('57분06초를 나눠 보면 앞쪽 자리가 좋았다'), { start: 3426, end: null, body: '57분06초를 나눠 보면 앞쪽 자리가 좋았다' });
  assert.deepEqual(one('15:40 이 장면은 좋다'), { start: 940, end: null, body: '이 장면은 좋다' });
  assert.deepEqual(one('열어잡기(10분30초)'), { start: 630, end: null, body: '열어잡기(10분30초)' });
  assert.equal(one('예시 07:10, 07:17').start, null);
  assert.equal(parseMemo('07:10 발 멈추기\n두 번째는 07:17에 나온다').length, 1);
});
test('첫 줄이 길면 제목은 짧게, 글은 빠짐없이', () => {
  const long = '가'.repeat(60);
  assert.deepEqual(splitBody(`일단 나오는 거 굿. ${long}\n둘째`), { title: '일단 나오는 거 굿.', text: `${long}\n둘째` });
  assert.deepEqual(splitBody(`${long}\n둘째`), { title: `${'가'.repeat(36)}…`, text: `${long}\n둘째` });
});

test('timeParts — 글 속 시간만 떼고, 이어 붙이면 원문 그대로다', () => {
  const at = (s) => { const p = timeParts(s); assert.equal(p.map((x) => x.text).join(''), s); return p.filter((x) => x.at != null).map((x) => x.at); };
  assert.deepEqual(at('57분06초를 보면 좋다\n그리고 1:03:12 참고'), [3426, 3792]);
  assert.deepEqual(at('1시간05분27초~06분00초'), [3927, 3960]);
  assert.deepEqual(at('03:12-03:40 여기'), [192, 220]);
  assert.deepEqual(at('5분만 뛰고 3:2 로 이김, 12:75'), []);
  assert.deepEqual(at(''), []);
});

test('readLabel·readNote — 안 읽음, 1~3, 3+ 그리고 여럿이면 사람 수', () => {
  assert.deepEqual([0, 1, 3, 4].map(readLabel), ['안 읽음', '읽음 1', '읽음 3', '읽음 3+']);
  const r = (...n) => n.map((x, i) => ({ num: i, name: 'x', n: x }));
  assert.equal(readNote({ myReads: 0, reads: [] }), '안 읽음');
  assert.equal(readNote({ myReads: null, reads: r(2) }), '읽음 2');
  assert.equal(readNote({ myReads: null, reads: r(2, 0, 4) }), '읽음 2/3명');
  assert.equal(readNote({ myReads: null, reads: [] }), '');
});

test('한 장면 등록 — 보던 곳의 5초 전을 시작으로, 아직 안 틀었으면 비운다', () => {
  assert.equal(momentOf(0), null);
  assert.equal(momentOf(0.4), null);
  assert.equal(momentOf(3.2), 0);
  assert.equal(momentOf(752.9), 747);
});
test('받은 피드백 주소 — 유형을 싣고 되읽는다', () => {
  assert.equal(gotUrl(), '/matches/?mine=1');
  for (const m of MARKS) assert.equal(markOf(new URLSearchParams(gotUrl(m).split('?')[1]).get('type')), m);
  assert.equal(markOf('없는값'), '');
  assert.equal(markOf(null), '');
});

test('영상 길이를 넘는 시간만 막고, 길이를 모르면 막지 않는다', () => {
  assert.equal(overLength(3600, 3600), '');
  assert.equal(overLength(5700, 3600), '영상 길이(1:00:00)를 넘는 시간입니다');
  assert.equal(overLength(5700, 0), '');
  assert.equal(overLength(null, 3600), '');
});

test('공개 범위를 한마디로 알린다', () => {
  const who = [{ name: '김하나' }, { name: '이두리' }];
  assert.equal(scopeNote({ scope: 'all', who: [] }), '');
  assert.equal(scopeNote({ scope: 'all', who }), '김하나, 이두리 태그');
  assert.equal(scopeNote({ scope: 'only', who }), '김하나, 이두리에게만');
  assert.equal(scopeNote({ scope: 'me', who: [] }), '나만 보기');
});
