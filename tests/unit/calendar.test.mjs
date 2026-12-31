import test from 'node:test';
import assert from 'node:assert/strict';
import { feedUrl, openUrl, subscribeUrl } from '../../src/lib/calendar.ts';
const K = '00000000-0000-4000-8000-000000000001', P = 'https://x.io/weekly-fc/calendar/';
const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/604.1', AND = 'Mozilla/5.0 (Linux; Android 16) Chrome/140 Mobile';
test('캘린더 구독 — 기기와 앱에 맞는 곳으로 보낸다', () => {
  assert.equal(subscribeUrl(K, IOS, P), feedUrl(K).replace('https:', 'webcal:'));
  assert.equal(subscribeUrl(K, AND, P), `${P}?k=${K}`);
  assert.equal(subscribeUrl(K, IOS + ' KAKAOTALK 26.9', P), `kakaotalk://web/openExternal?url=${encodeURIComponent(`${P}?k=${K}`)}`);
  assert.match(subscribeUrl(K, AND + ' KAKAOTALK 26.9', P), /^intent:\/\/x\.io\/weekly-fc\/calendar\/\?k=0000/);
  assert.equal(new URL(openUrl(K, AND)).searchParams.get('cid'), feedUrl(K).replace('https:', 'webcal:'));
});
