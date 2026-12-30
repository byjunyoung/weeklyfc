// 본인인증(2026-09-24) — 세션 토큰이 서버 호출에 실리는지, 만료 직전엔 갱신하는지, 오류 문구.
import test from 'node:test';
import assert from 'node:assert/strict';
import { accessToken, authMessage, finishKakao, kakaoReady, kakaoReturn, kakaoUrl, maskEmail, logout } from '../../src/lib/auth.ts';
import { rpc } from '../../src/lib/api.ts';

function withStorage(run) {
  const mk = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m }; };
  const g = globalThis;
  const prev = { ls: Object.getOwnPropertyDescriptor(g, 'localStorage'), ss: Object.getOwnPropertyDescriptor(g, 'sessionStorage'), w: g.window };
  const ls = mk(), ss = mk();
  Object.defineProperty(g, 'localStorage', { value: ls, configurable: true, writable: true });
  Object.defineProperty(g, 'sessionStorage', { value: ss, configurable: true, writable: true });
  g.window = { dispatchEvent: () => true };
  const restore = () => {
    if (prev.ls) Object.defineProperty(g, 'localStorage', prev.ls); else delete g.localStorage;
    if (prev.ss) Object.defineProperty(g, 'sessionStorage', prev.ss); else delete g.sessionStorage;
    if (prev.w === undefined) delete g.window; else g.window = prev.w;
  };
  return Promise.resolve(run(ls)).finally(restore);
}
const now = () => Math.floor(Date.now() / 1000);

test('로그인 중이면 rpc 가 Authorization 에 access 토큰을 싣는다', () => withStorage(async (ls) => {
  ls.setItem('wfc_session_v1', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: now() + 3600, email: 'a@b.c' }));
  const orig = globalThis.fetch; let seen;
  globalThis.fetch = async (url, init) => { seen = init; return { ok: true, status: 200, text: async () => '{}' }; };
  try {
    await rpc('me', {}, 'https://ex', 'pk');
    assert.equal(seen.headers.Authorization, 'Bearer AT');
    assert.equal(seen.headers.apikey, 'pk');
  } finally { globalThis.fetch = orig; }
}));

test('만료 60초 전이면 refresh 토큰으로 갱신하고 새 토큰을 쓴다', () => withStorage(async (ls) => {
  ls.setItem('wfc_session_v1', JSON.stringify({ access_token: 'OLD', refresh_token: 'RT', expires_at: now() + 30, email: 'a@b.c' }));
  const orig = globalThis.fetch; const calls = [];
  globalThis.fetch = async (url, init) => { calls.push([url, JSON.parse(init.body)]); return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'NEW', refresh_token: 'RT2', expires_in: 3600 }) }; };
  try {
    assert.equal(await accessToken(), 'NEW');
    assert.match(calls[0][0], /\/auth\/v1\/token\?grant_type=refresh_token$/);
    assert.deepEqual(calls[0][1], { refresh_token: 'RT' });
    assert.equal(JSON.parse(ls.getItem('wfc_session_v1')).refresh_token, 'RT2');
  } finally { globalThis.fetch = orig; }
}));

test('갱신이 거절되면(401) 로그아웃된 것으로 본다, 망 끊김이면 옛 토큰을 그대로 쓴다', () => withStorage(async (ls) => {
  const orig = globalThis.fetch;
  try {
    ls.setItem('wfc_session_v1', JSON.stringify({ access_token: 'OLD', refresh_token: 'RT', expires_at: now() + 10, email: 'a@b.c' }));
    globalThis.fetch = async () => { throw new TypeError('fetch failed'); };
    assert.equal(await accessToken(), 'OLD');
    globalThis.fetch = async () => ({ ok: false, status: 401, text: async () => '{"msg":"Invalid Refresh Token"}' });
    assert.equal(await accessToken(), null);
    assert.equal(ls.getItem('wfc_session_v1'), null);
  } finally { globalThis.fetch = orig; }
}));

test('로그아웃하면 세션·me 를 지운다(서버 호출이 실패해도)', () => withStorage(async (ls) => {
  ls.setItem('wfc_session_v1', JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_at: now() + 3600, email: 'a@b.c' }));
  ls.setItem('wfc_me_v2', JSON.stringify({ login: true, num: 3 }));
  const orig = globalThis.fetch;
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  try { await logout(); assert.equal(ls.getItem('wfc_session_v1'), null); assert.equal(ls.getItem('wfc_me_v2'), null); }
  finally { globalThis.fetch = orig; }
}));

test('authMessage — 코드 만료·틀림, 보내기 제한, 이메일 형식', () => {
  assert.match(authMessage(403, { error_code: 'otp_expired', msg: 'Token has expired or is invalid' }), /코드가 틀렸거나 만료/);
  assert.match(authMessage(429, { error_code: 'over_email_send_rate_limit' }), /잠시 뒤/);
  assert.match(authMessage(400, { error_code: 'email_address_invalid' }), /이메일 주소/);
  assert.equal(authMessage(500, { msg: 'boom' }), 'boom');
});

test('maskEmail — 앞 두 글자만', () => {
  assert.equal(maskEmail('abcdef@gmail.com'), 'ab***@gmail.com');
  assert.equal(maskEmail('x'), 'x');
});

test('카카오 — 떠날 때 적어 둔 값이 있어야 돌아온 code 를 로그인으로 바꾼다, 보던 화면 주소는 남는다', () => withStorage(async (ls) => {
  const g = globalThis, orig = g.fetch, loc = g.location, hist = g.history; const calls = []; let url = 'https://x.io/weekly-fc/matches/scenes/?id=64&code=C1';
  g.location = { get href() { return url; } }; g.history = { state: null, replaceState: (_s, _t, u) => { url = u; } };
  g.fetch = async (u, init) => { calls.push([u, JSON.parse(init.body)]); return { ok: true, status: 200, text: async () => JSON.stringify({ access_token: 'KT', refresh_token: 'R', expires_in: 3600, user: { email: 'k@x.com' } }) }; };
  try {
    assert.equal(await finishKakao(), false); // 남이 준 주소로 온 code
    assert.equal(calls.length, 0);
    const to = new URL(await kakaoUrl('https://x.io/weekly-fc/matches/scenes/?id=64#top'));
    assert.equal(to.searchParams.get('provider'), 'kakao');
    assert.equal(to.searchParams.get('redirect_to'), 'https://x.io/weekly-fc/matches/scenes/?id=64');
    const v = JSON.parse(ls.getItem('wfc_pkce_v1'));
    const sum = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v))).toString('base64url');
    assert.equal(to.searchParams.get('code_challenge'), sum);
    assert.equal(await finishKakao(), true);
    assert.match(calls[0][0], /token\?grant_type=pkce$/);
    assert.deepEqual(calls[0][1], { auth_code: 'C1', code_verifier: v });
    assert.equal(url, 'https://x.io/weekly-fc/matches/scenes/?id=64');
    assert.equal(JSON.parse(ls.getItem('wfc_session_v1')).email, 'k@x.com');
    assert.equal(await finishKakao(), false);
  } finally { g.fetch = orig; g.location = loc; g.history = hist; }
}));
test('카카오 — 취소·이메일 미동의 문구, 서버가 꺼져 있거나 못 물어보면 버튼 없음', async () => {
  assert.match(kakaoReturn('https://x.io/?error=access_denied#error=access_denied&sb=').error, /취소/);
  assert.match(kakaoReturn('https://x.io/?error=access_denied&error_code=provider_email_needs_verification').error, /이메일 제공/);
  assert.match(kakaoReturn('https://x.io/?error=server_error').error, /실패/);
  assert.equal(kakaoReturn('https://x.io/a/?id=1&error=x&error_description=y#error=x&sb=').clean, 'https://x.io/a/?id=1');
  const orig = globalThis.fetch;
  try {
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ external: { kakao: true } }) }); assert.equal(await kakaoReady(), true);
    globalThis.fetch = async () => ({ ok: true, json: async () => ({ external: { kakao: false } }) }); assert.equal(await kakaoReady(), false);
    globalThis.fetch = async () => { throw new TypeError('x'); }; assert.equal(await kakaoReady(), false);
  } finally { globalThis.fetch = orig; }
});
