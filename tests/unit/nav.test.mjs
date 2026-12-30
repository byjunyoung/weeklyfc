import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV, activeNav } from '../../src/lib/nav.ts';
const at = (p) => { const a = activeNav(p); return [a.top?.label ?? null, a.sub?.label ?? null]; };
test('메뉴는 다섯 — 폰 하단 탭에 한 줄로 들어가는 수', () => assert.deepEqual(NAV.map((n) => n.label), ['홈', '경기', '티어', '명단', '안내']));
test('activeNav: 경로마다 정확히 하나', () => {
  assert.deepEqual(at('/'), ['홈', null]);
  assert.deepEqual(at('/squad/12/'), ['명단', null]);
  assert.deepEqual(at('/squad/place/'), ['티어', null], '배치 대결은 티어에 속한다');
  assert.deepEqual(at('/tier/'), ['티어', null]);
  assert.deepEqual(at('/matches/'), ['경기', '지난 경기']);
  assert.deepEqual(at('/matches/new/'), ['경기', '팀 짜기']);
  assert.deepEqual(at('/lineup/'), ['경기', '라인업']);
  assert.deepEqual(at('/guide/'), ['안내', '가이드']);
  assert.deepEqual(at('/tactics/'), ['안내', '전술']);
  assert.deepEqual(at('/kit/'), ['안내', '자료']);
  assert.deepEqual(at('/stats/'), [null, null]);
});
