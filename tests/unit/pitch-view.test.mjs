import test from 'node:test';
import assert from 'node:assert/strict';
import { pitchHtml, pitchLines, PITCH_DIM } from '../../src/components/pitch-view.ts';
import { initial, place, moveSlot } from '../../src/lib/lineup.ts';

const P = (num, name, pos, s = 70) => ({ num, jersey: num, name, pos, detail: '', foot: '', vest: null, note: '', pace: s, dribble: s, pass: s, shoot: s, defend: s, stamina: s, rot: null, avatar: '' });
const count = (html, needle) => html.split(needle).length - 1;

test('슬롯마다 버튼 하나, 빈 자리는 라벨을 보여준다', () => {
  const html = pitchHtml(initial(6), [], null);
  assert.equal(count(html, 'data-slot="'), 6);
  assert.equal(count(html, 'bd-empty'), 6);
  assert.ok(html.includes('>GK</button>'));
});

test('선수가 선 자리는 이름을 넣고 이스케이프한다 — title 속성까지', () => {
  const s = place(initial(5), 0, 1);
  const html = pitchHtml(s, [P(1, '<김>', 'GK', 80)], null);
  assert.ok(html.includes('&lt;김&gt;'));
  assert.ok(!html.includes('<김>'), '이름이 날것으로 새면 title 속성이 깨져 마크업이 무너진다');
  assert.equal(count(html, 'bd-card'), 1);
  assert.ok(!/pcard-(gold|silver|bronze)/.test(html), '등급 금속 면은 뺐다 — 자리엔 아바타와 이름만 둔다');
});

test('고른 자리에 is-selected, 포지션이 다른 자리에 선 선수는 is-oop', () => {
  const s = place(place(initial(5), 0, 1), 1, 2);
  const html = pitchHtml(s, [P(1, 'a', 'GK'), P(2, 'b', 'FW')], 1);
  assert.equal(count(html, 'is-selected'), 1);
  const btn = html.match(/<button[^>]*data-slot="1"[^>]*>/)[0];
  assert.ok(btn.includes('is-selected'), '고른 자리는 1번');
  assert.equal(count(html, 'is-oop'), 1);
});

test('옮긴 자리는 옮긴 좌표를 % 로 쓴다', () => {
  const html = pitchHtml(moveSlot(initial(5), 0, [0.1, 0.25]), [], null);
  assert.ok(html.includes('left:10.0%;top:25.0%'));
});

test('경기장별 viewBox 와 비율', () => {
  assert.ok(pitchLines('futsal').includes('viewBox="0 0 20 40"'));
  assert.ok(pitchLines('soccer').includes('viewBox="0 0 68 105"'));
  assert.deepEqual(PITCH_DIM.futsal, { w: 20, h: 40 });
  const s = { ...initial(8), pitch: 'soccer' };
  assert.ok(pitchHtml(s, [], null).includes('aspect-ratio:68 / 105'));
});

test('자리엔 등번호와 이름만 — 나머지 정보는 title·aria-label 로 남긴다', () => {
  const html = pitchHtml(place(initial(5), 0, 1), [P(1, '김현서', 'FW', 80)], null);
  const btn = html.match(/<button[^>]*data-slot="0"[^>]*>[\s\S]*?<\/button>/)[0];
  assert.ok(btn.includes('class="face face-fw"') && btn.includes('class="bd-name">김현서<'));
  assert.ok(!btn.includes('80'), '능력치는 자리에 안 그린다');
  for (const a of ['title', 'aria-label']) assert.ok(btn.includes(`${a}="GK · 김현서 (FW)"`), a);
});
test('같은 상태면 문자열이 같다 (dangerouslySetInnerHTML 계약)', () => {
  const s = place(initial(5), 0, 1), ps = [P(1, '김현서', 'GK', 80)];
  assert.equal(pitchHtml(s, ps, null), pitchHtml(s, ps, null));
});
