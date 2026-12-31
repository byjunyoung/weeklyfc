import test from 'node:test';
import assert from 'node:assert/strict';
import { pushSupport } from '../../src/lib/push.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 Version/18.7 Mobile/15E148 Safari/604.1';
test('푸시를 켤 수 있는지 브라우저로 가른다', () => {
  assert.equal(pushSupport(IPHONE, 5, false, ''), 'install');
  assert.equal(pushSupport('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', 5, false, ''), 'install');   // 아이패드
  assert.equal(pushSupport(IPHONE, 5, true, 'default'), 'off');
  assert.equal(pushSupport(IPHONE + ' KAKAOTALK 26.7.3', 5, true, 'default'), 'inapp');
  assert.equal(pushSupport('Mozilla/5.0 (Linux; Android 15) Chrome/140', 5, true, 'denied'), 'blocked');
  assert.equal(pushSupport('Mozilla/5.0 (X11; Linux) Old/1', 0, false, ''), 'none');
});
