import test from 'node:test';
import assert from 'node:assert/strict';
import { NAV, activeNav } from '../../src/lib/nav.ts';
const at = (p) => { const a = activeNav(p); return [a.top?.label ?? null, a.sub?.label ?? null]; };
test('메뉴는 넷 — 명단과 티어는 선수 하나로', () => assert.deepEqual(NAV.map((n) => n.label), ['홈', '경기', '선수', '안내']));
test('activeNav: 경로마다 정확히 하나', () => {
  assert.deepEqual(at('/'), ['홈', null]);
  assert.deepEqual(at('/squad/12/'), ['선수', '명단']);
  assert.deepEqual(at('/squad/place/'), ['선수', '티어'], '배치 대결은 티어에 속한다');
  assert.deepEqual(at('/squad/'), ['선수', '명단']);
  assert.deepEqual(at('/tier/'), ['선수', '티어']);
  assert.deepEqual(at('/matches/'), ['경기', '지난 경기']);
  assert.deepEqual(at('/matches/new/'), ['경기', '팀 짜기']);
  assert.deepEqual(at('/lineup/'), ['경기', '라인업']);
  assert.deepEqual(at('/guide/'), ['안내', '가이드']);
  assert.deepEqual(at('/tactics/'), ['안내', '전술']);
  assert.deepEqual(at('/posts/'), ['안내', '공지']);
  assert.deepEqual(at('/stats/'), [null, null]);
});
