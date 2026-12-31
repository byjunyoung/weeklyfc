// src/lib/auth.ts — 카카오 로그인. 2026-12-31 이메일 코드 로그인을 걷고 하나로 합쳤다(이메일로 들어와 있던 기기는 로그아웃할 때까지 그대로 쓴다).
// 라이브러리 없이 Supabase Auth REST 를 부른다(api.ts 가 fetch 로 RPC 를 부르는 것과 같은 이유 — 번들이 안 커진다).
//
// 이 파일이 들고 있는 두 가지:
//   세션  — access·refresh 토큰(이 기기 localStorage). access 는 1시간, 만료 60초 전부터 갱신.
//   me    — 서버 me() 의 마지막 응답(이름 차지·관리자·오늘 판수). 화면이 매번 서버를 기다리지 않게 둔다.
// 바뀌면 wfc:me · wfc:admin 을 보낸다 — 옛 화면들이 이 두 이벤트로 "나"와 관리자 여부를 다시 읽는다.
import { SUPABASE_KEY, SUPABASE_URL } from './backend.ts';

const SESSION_KEY = 'wfc_session_v1';
const ME_KEY = 'wfc_me_v2';

export type Session = { access_token: string; refresh_token: string; expires_at: number; email: string; nick?: string };
export type Me = { login: boolean; email?: string; num?: number | null; name?: string | null; admin?: boolean; today?: number; todayBy?: Record<string, number>; canChange?: boolean; placed?: number[] };

const store = {
  get<T>(k: string): T | null { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } },
  set(k: string, v: unknown): void { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
const emit = (): void => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event('wfc:me'));
  window.dispatchEvent(new Event('wfc:admin'));
};

export const session = (): Session | null => store.get<Session>(SESSION_KEY);
export const cachedMe = (): Me => store.get<Me>(ME_KEY) ?? { login: false };
export function setCachedMe(me: Me): void { store.set(ME_KEY, me); emit(); }

type Raw = Record<string, unknown>;
async function authPost(path: string, body: unknown, token?: string): Promise<Raw> {
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${SUPABASE_URL}/auth/v1${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  const text = await res.text();
  const json = (text ? JSON.parse(text) : {}) as Raw;
  if (!res.ok) throw new Error(authMessage(res.status, json));
  return json;
}

/** Supabase Auth 오류 → 한국어. 코드가 없으면 원문을 그대로 둔다(모르는 오류를 숨기지 않는다). */
export function authMessage(status: number, j: Raw): string {
  const raw = String(j.msg ?? j.error_description ?? j.message ?? '');
  if (status === 429) return '잠시 뒤에 다시 시도해 주세요';
  return raw || `로그인 서버 오류 ${status}`;
}

function saveSession(r: Raw, email: string): Session {
  const s: Session = {
    access_token: String(r.access_token ?? ''), refresh_token: String(r.refresh_token ?? ''),
    expires_at: Number(r.expires_at ?? Math.floor(Date.now() / 1000) + Number(r.expires_in ?? 3600)),
    email: String((r.user as Raw | undefined)?.email ?? email),
    nick: String(((r.user as Raw | undefined)?.user_metadata as Raw | undefined)?.name ?? ''),   // 카톡 프로필 이름 — 본인이 바꿀 수 있어 추천에만 쓴다
  };
  store.set(SESSION_KEY, s);
  return s;
}

// ── 카카오 로그인(2026-12-31) ─────────────────────────────────
// 카카오 화면에 다녀오면 주소에 ?code= 가 붙는다. 떠나기 전에 이 기기에 적어 둔 값(verifier)이 있어야만 로그인으로 바꾼다 —
// 남이 만든 로그인 주소를 눌러 엉뚱한 계정으로 들어가는 일을 막는다.
const PKCE_KEY = 'wfc_pkce_v1';
const b64url = (b: Uint8Array): string => btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** 카카오 로그인 주소를 만든다. 끝나면 back(보던 화면)으로 돌아온다. */
export async function kakaoUrl(back: string): Promise<string> {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  store.set(PKCE_KEY, verifier);
  const q = new URLSearchParams({ provider: 'kakao', redirect_to: back.split('#')[0], code_challenge: challenge, code_challenge_method: 's256' });
  return `${SUPABASE_URL}/auth/v1/authorize?${q}`;
}

/** 돌아온 주소에서 code·오류를 읽고, 그것만 뺀 주소를 돌려준다. */
export function kakaoReturn(url: string): { code: string | null; error: string | null; clean: string } {
  const u = new URL(url), h = new URLSearchParams(u.hash.slice(1));
  const get = (k: string) => u.searchParams.get(k) ?? h.get(k);
  const code = u.searchParams.get('code'), kind = get('error_code') ?? '', failed = get('error');
  const error = !failed ? null
    : kind === 'provider_email_needs_verification' ? '카카오에서 이메일 제공에 동의해야 로그인할 수 있습니다'
    : failed === 'access_denied' ? '카카오 로그인을 취소했습니다'
    : '카카오 로그인에 실패했습니다. 다시 시도해 주세요';
  for (const k of ['code', 'error', 'error_code', 'error_description']) u.searchParams.delete(k);
  if (failed || h.has('sb')) u.hash = '';
  return { code, error, clean: u.toString() };
}

/** 카카오에서 돌아온 화면이면 로그인을 마친다. 돌아온 것이 아니면 false. */
export async function finishKakao(): Promise<boolean> {
  const verifier = store.get<string>(PKCE_KEY);
  if (!verifier) return false;
  const { code, error, clean } = kakaoReturn(location.href);
  if (!code && !error) return false; // 카카오 화면에서 뒤로 온 경우 — 다음 시도 때 새 값으로 덮인다
  store.set(PKCE_KEY, null);
  history.replaceState(history.state, '', clean);
  if (error) throw new Error(error);
  saveSession(await authPost('/token?grant_type=pkce', { auth_code: code, code_verifier: verifier }), '');
  return true;
}

let refreshing: Promise<string | null> | null = null;
/** 쓸 수 있는 access 토큰. 곧 만료면 갱신한다. 갱신이 실패하면 로그아웃된 것으로 본다(null). */
export async function accessToken(): Promise<string | null> {
  const s = session();
  if (!s) return null;
  if (s.expires_at - Date.now() / 1000 > 60) return s.access_token;
  if (refreshing) return refreshing;
  refreshing = (async () => {
    try {
      const r = await authPost('/token?grant_type=refresh_token', { refresh_token: s.refresh_token });
      return saveSession(r, s.email).access_token;
    } catch (e) {
      // 망이 끊긴 것(fetch 의 TypeError)은 로그아웃 사유가 아니다 — 옛 토큰을 그대로 쓰고 다음에 다시 갱신한다.
      if (e instanceof TypeError) return s.access_token;
      store.set(SESSION_KEY, null); store.set(ME_KEY, null); emit();
      return null;
    } finally { refreshing = null; }
  })();
  return refreshing;
}

export async function logout(): Promise<void> {
  const s = session();
  store.set(SESSION_KEY, null); store.set(ME_KEY, null);
  emit();
  if (s) { try { await authPost('/logout', {}, s.access_token); } catch { /* 서버 쪽 무효화는 실패해도 이 기기에선 이미 나갔다 */ } }
}

/** 이메일 가운데를 가린다 — ab***@gmail.com. 관리자 화면에서 쓴다. */
export const maskEmail = (e: string): string => {
  const [id, host] = e.split('@');
  if (!host) return e;
  return `${id.slice(0, 2)}***@${host}`;
};
