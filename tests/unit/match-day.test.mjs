import test from 'node:test';
import assert from 'node:assert/strict';
import { comingSaturday, guestLabel } from '../../src/lib/matches.ts';
test('다가오는 토요일', () => {
  assert.equal(comingSaturday('2026-12-31'), '2027-01-02'); assert.equal(comingSaturday('2027-01-02'), '2027-01-02'); assert.equal(comingSaturday('2027-01-03'), '2027-01-09');
});
test('용병 이름은 한 번만', () => { assert.equal(guestLabel('가람 용병1'), '가람 용병1'); assert.equal(guestLabel('가람 친구'), '가람 친구(용병)'); });
