import test from 'node:test';
import assert from 'node:assert/strict';
import { comingDuty, applyRoster, noticeText, parseIntro, parseRoster, payersOf, settleText, shareOf, teamsText } from '../../src/lib/kakao.ts';
import { initialTeams, membersOf } from '../../src/lib/teams.ts';

const P = (num, name) => ({ num, jersey: num, name, pos: '', detail: '', foot: '', vest: null, note: '', pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70, rot: null, avatar: '' });
const R = [P(1, '김가람'), P(2, '이나무'), P(3, '박다온'), P(4, '최라온'), P(5, '정마루'), P(6, '강바다'), P(7, '오바다'), P(8, '한솔')];
const names = (r) => r.picked.map((n) => R.find((p) => p.num === n).name);

test('팀 공지: 조끼 머리, 인원, 용병 여럿, 안내 줄', () => {
  const r = parseRoster('[노조끼] 7명\n가람 / 가람 용병 +3 / 나무\n\n[주황조끼-2명]\n다온, 라온용병1\n\n[야광조끼팀] 마루 / 한솔\n\n*내일 08시 가나공원 A 입니다.\n*7월 당번은 @김가람 입니다', R);
  assert.deepEqual(names(r), ['김가람', '이나무', '박다온', '정마루', '한솔']);
  assert.deepEqual(r.guests.map((g) => g.name), ['가람 용병1', '가람 용병2', '가람 용병3', '라온 용병1']);
  assert.equal(r.teams, 3); assert.deepEqual(r.unknown, []);
  assert.equal(r.assign.p1, 0); assert.equal(r.assign.gk0, 0); assert.equal(r.assign.p3, 1); assert.equal(r.assign.p8, 2);
});
test('명단: 줄마다 이름, 번호와 체크, 별명, 성이 같은 이름, 모르는 이름', () => {
  const r = parseRoster('1. 가람\n2) @이나무\n✅ 다온\n해피 라온\njw마루\n바다\nY\n한솔 가람', R);
  assert.deepEqual(names(r), ['김가람', '이나무', '박다온', '최라온', '정마루', '한솔']);
  assert.deepEqual(r.unknown, ['바다', 'Y']); assert.equal(r.teams, null);
  const again = parseRoster('바다\nY\n강바다', R, { 바다: 7, Y: 0 });
  assert.deepEqual(names(again), ['오바다', '강바다']); assert.deepEqual(again.guests.map((g) => g.name), ['Y']);
});
test('명단에 없는 세 글자 이름을 비슷한 사람으로 넘겨짚지 않는다', () => {
  assert.deepEqual(parseRoster('박가람', R).unknown, ['박가람']);
});
test('용병 표기: +2 와 2명은 두 사람, 용병2 는 한 사람, 괄호와 인사말은 뗀다', () => {
  const g = (t) => parseRoster(t, R).guests.map((x) => x.name);
  assert.deepEqual(g('나무용병1, 나무용병2'), ['나무 용병1', '나무 용병2']);
  assert.deepEqual(parseRoster('이나무 / 이나무 용병+2', R).picked, [2]);
  assert.deepEqual(g('이나무 / 이나무 용병+2'), ['이나무 용병1', '이나무 용병2']);
  assert.deepEqual(g('나무용병 2명'), ['나무 용병1', '나무 용병2']);
  assert.deepEqual(g('나무용병+2 (교회팀)'), ['나무 용병1', '나무 용병2']);
  assert.deepEqual(parseRoster('낼 이렇게 해볼게요~ 패치있음\n반갑습니다\n가람(Garam)', R), { picked: [1], guests: [], assign: {}, teams: null, unknown: [] });
});
test('사람이 아닌 줄은 건너뛴다', () => {
  const r = parseRoster('11/7 음료 정산\n20,400 / 1,360원씩 보내주시면 됩니다\n국민 123-456-789012\n10:30\nhttps://a.b/c\n(14명)\n가람', R);
  assert.deepEqual(names(r), ['김가람']); assert.deepEqual(r.unknown, []);
});
test('붙여 넣으면 온 사람이 바뀌고, 나눠 둔 팀은 남은 사람만 지킨다', () => {
  const st = { ...initialTeams(), picked: [1, 2], assign: { p1: 2, p2: 1 } };
  const next = applyRoster(st, parseRoster('가람\n다온', R), R);
  assert.deepEqual(next.picked, [1, 3]); assert.deepEqual(next.assign, { p1: 2 }); assert.equal(membersOf(next, R).length, 2);
});
test('팀이 없는 명단은 바로 나눈다: 14명까지 두 팀, 15명부터 세 팀', () => {
  const go = (n) => applyRoster(initialTeams(), parseRoster(`가람\n나무 용병+${n - 1 > 12 ? 12 : n - 1}${n > 13 ? `\n다온 용병+${n - 13}` : ''}`, R), R);
  const a = go(14), b = go(15);
  assert.equal(a.teams, 2); assert.equal(Object.keys(a.assign).length, 14); assert.equal(b.teams, 3); assert.equal(Object.keys(b.assign).length, 15);
});
test('자기소개 세 가지 꼴', () => {
  assert.deepEqual(parseIntro('안녕하세요!!\n홍길동\n01012345678\n공격수,윙백\n오른발\n27살 1999년생 입니다'), { name: '홍길동', phone: '010-1234-5678', pos: 'FW', foot: '오른발' });
  assert.deepEqual(parseIntro('- 이름 :  홍길동\n- 연락처 : 010-1234-5678\n- 선호 포지션 (축구 기준) : 윙백\n- 주발 : 왼발\n- 나이 (OO년생) : 95년생'), { name: '홍길동', phone: '010-1234-5678', pos: 'DF', foot: '왼발' });
  assert.equal(parseIntro('이름:홍길동\n연락처:010 1234 5678\n선호 포지션: x').pos, '');
  assert.equal(parseIntro('홍길동\n공미').pos, 'MF');
  assert.deepEqual(parseIntro('안녕하세요'), { name: '', phone: '', pos: '', foot: '' });
});

const m = { id: 9, date: '2027-01-02', video: '', opponent: '', scoreUs: null, scoreThem: null, time: '08시', place: '가나공원', lineup: [
  { vest: 'none', members: [{ num: 1, name: '김가람' }, { num: null, name: '가람 용병1' }] },
  { vest: 'orange', members: [{ num: 6, name: '강바다' }, { num: 7, name: '오바다' }] }] };
test('공지: 내일·당번 불참·링크', () => {
  assert.equal(teamsText(m.lineup), '[노조끼] 2명\n가람 / 가람 용병1\n\n[주황조끼] 2명\n강바다 / 오바다');
  assert.deepEqual(comingDuty(m, ['김가람', '이나무', '-']), ['김가람']);
  const t = noticeText({ m, today: '2027-01-01', duty: ['김가람', '이나무'], memo: '따뜻하게 입고 오세요\n', link: 'https://x' });
  assert.ok(t.startsWith('[1/2 매치 공지]\n\n[노조끼] 2명'));
  assert.ok(t.includes('*내일(1/2) 08시 가나공원입니다.')); assert.ok(t.includes('*1월 음료 당번은 @김가람 입니다\n')); // 둘 중 한 명만 오면 된다 — 오는 사람만 적고 대신할 분을 찾지 않는다
  assert.ok(!t.includes('이나무') && !t.includes('불참'));
  assert.ok(noticeText({ m, today: '2027-01-01', duty: ['김가람', '강바다'], memo: '', link: '' }).endsWith('@김가람 @강바다 입니다'));
  assert.ok(noticeText({ m, today: '2027-01-01', duty: ['이나무', '-'], memo: '', link: '' }).endsWith('@이나무 입니다. 불참이라 대신할 분을 구해 주세요'));
  assert.ok(t.includes('*따뜻하게 입고 오세요\n\nhttps://x'));
  assert.ok(noticeText({ m, today: '2027-01-02', duty: ['박다온', '이나무'], memo: '', link: '' }).endsWith('@박다온 @이나무 입니다. 두 분 다 불참이라 대신할 분을 구해 주세요'));
});
test('공지 글을 다시 붙여 넣으면 같은 팀이 된다', () => {
  const r = parseRoster(noticeText({ m, today: '2027-01-01', duty: ['이나무', '박다온'], memo: '', link: 'https://x' }), R);
  assert.deepEqual(r.picked, [1, 6, 7]); assert.deepEqual(r.unknown, []); assert.equal(r.guests.length, 1); assert.equal(r.assign.p6, 1);
});
test('정산: 10원 아래 버림, 낸 사람은 이름에서만 빠진다', () => {
  assert.equal(shareOf(19100, 8), 2380); assert.equal(shareOf(20400, 15), 1360); assert.equal(shareOf(100, 0), 0);
  const people = payersOf(m).filter((p) => !p.guest);
  const t = settleText({ date: m.date, costs: [{ label: '구장', amount: 100000 }, { label: '음료', amount: 10000 }], people, payer: 'p1', account: '국민 000 홍길동', guestsOut: true });
  assert.equal(t, '[1/2 구장·음료 정산] 용병 제외 3명\n\n구장 100,000원 + 음료 10,000원 = 110,000원\n1인당 36,660원씩 보내고 이름 지워 주세요\n\n국민 000 홍길동\n\n강바다\n오바다');
});
