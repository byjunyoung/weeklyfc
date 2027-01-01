import test from 'node:test';
import assert from 'node:assert/strict';
import { PLACES, mapUrl } from '../../src/lib/rules.ts';

const at = (place) => decodeURIComponent(mapUrl(place).replace('https://map.naver.com/p/', ''));
test('지도: 자주 가는 구장은 그 장소를 바로 열고, 처음 가는 구장은 적은 이름으로 찾는다', () => {
  assert.deepEqual(PLACES.map(at), ['entry/place/1161529878', 'entry/place/1622698366', 'entry/place/1963972785']);
  assert.equal(at(' 모란공원 풋살장 '), at('모란공원'));
  assert.equal(at('광주 다이나믹'), at('다이나믹'));
  assert.equal(at('황새울공원 풋살장'), 'search/황새울공원 풋살장');
  assert.equal(at('A/B 구장?'), 'search/A/B 구장?');
});
