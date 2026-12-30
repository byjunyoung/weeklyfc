// 팀 나누기 공유 이미지(2026-09-25) — 가짜 컨텍스트로 실제로 그려 보고 검사한다(tier-image.test 와 같은 방식).
import test from 'node:test';
import assert from 'node:assert/strict';
import { drawTeamsImage, teamsLayout } from '../../src/components/teams-image.ts';
import { IMG_W } from '../../src/components/share-image.ts';
import { nameMapOf } from '../../src/lib/teams.ts';
import { fakeCanvas, overlap } from '../helpers/fake-canvas.mjs';

const P = (num, name) => ({ num, jersey: num, name, pos: '', detail: '', foot: '', vest: null, note: '',
  pace: 70, dribble: 70, pass: 70, shoot: 70, defend: 70, stamina: 70, rot: null, avatar: '' });
const PLAYERS = [P(2, '김현서'), P(3, '김준영'), P(1, '강준영'), P(4, '이동훈')];
const LINEUP = [
  { vest: 'none', members: [{ num: 2, name: '김현서' }, { num: null, name: '오준 용병+2' }] },
  { vest: 'orange', members: [{ num: 3, name: '김준영' }, { num: 1, name: '강준영' }] },
  { vest: 'neon', members: [{ num: 4, name: '이동훈' }] },
];

test('nameMapOf — 준영이 둘이면 둘 다 성을 붙이고, 용병은 그대로', () => {
  const m = nameMapOf(LINEUP.flatMap((t) => t.members));
  assert.equal(m.get('p2'), '현서'); assert.equal(m.get('p3'), '김준영'); assert.equal(m.get('p1'), '강준영');
  assert.equal(m.get('오준 용병+2'), '오준 용병+2');
});

const TW = (t) => [...t].length * 36;   // 가짜 글자 폭

test('teamsLayout — 줄은 조끼 순서, 폭이 차면 다음 줄, 높이는 내용만큼', () => {
  const lay = teamsLayout(LINEUP, TW);
  assert.deepEqual(lay.rows.map((r) => r.vest), ['none', 'orange', 'neon']);
  assert.deepEqual(lay.rows.map((r) => r.chips.length), [2, 2, 1]);
  const big = teamsLayout(['none', 'orange', 'neon', 'black'].map((v, k) => ({ vest: v, members: Array.from({ length: 12 }, (_, i) => ({ num: k * 20 + i + 1, name: `선수${k * 20 + i + 1}` })) })), TW);
  assert.ok(big.height > lay.height);
  const chips = big.rows.flatMap((r) => r.chips).map((c) => ({ ...c, h: 60 }));
  for (const c of chips) assert.ok(c.x + c.w <= IMG_W - 64 && c.y + c.h <= big.height, JSON.stringify(c));
  chips.forEach((a, i) => chips.slice(i + 1).forEach((b) => assert.ok(!overlap(a, b), `${a.name} × ${b.name}`)));
});

test('drawTeamsImage — 조끼 색, 전체 이름, 용병 표시, 능력치 숫자 없음', () => {
  const f = fakeCanvas();
  const lay = drawTeamsImage(f.canvas, LINEUP, PLAYERS, '9월 27일 (일), 5명', 'WEEKLY FC 팀 나누기');
  assert.deepEqual([f.canvas.width, f.canvas.height], [IMG_W, lay.height]);
  for (const c of ['#e5e5e5', '#e67e22', '#c8ff3d']) assert.ok(f.circles.some((r) => r.fill === c), `조끼 ${c}`);
  for (const t of ['노조끼', '주황조끼', '야광조끼', '김현서', '김준영', '강준영', '이동훈', '오준 용병+2 (용병)', 'WEEKLY FC 팀 나누기']) assert.ok(f.texts.some((x) => x.t === t), t);
  assert.ok(!f.texts.some((x) => x.t === '70' || /undefined|NaN/.test(x.t + x.font)));
});
