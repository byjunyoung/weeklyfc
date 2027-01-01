// src/lib/backend.ts — Supabase 프로젝트 주소와 공개 키.
// 둘 다 **브라우저에 실리게 만든 공개용 값**이다(비밀 키가 아니다). 전권을 가진 service_role 키는
// 어디에도 두지 않는다 — 모든 쓰기는 DB 함수가 로그인 토큰으로 누구인지 확인한다(2026-09-24 본인인증).
export const SUPABASE_URL = 'https://irltzwgijbbodkgzmnrc.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_Aum9yotpAs5M7_3g9DqA5Q_Q7mLRlMk';

/** 보내고 JSON 으로 받는다. 브라우저가 영어로 내는 오류(「Failed to fetch」 등)는 여기서 한국어로 바꾼다.
 *  끊긴 것은 TypeError 그대로 둔다 — auth.ts 가 이것으로 로그아웃할 일인지 가린다. 시간 초과(AbortError)는 부른 쪽이 다룬다. */
export async function send(url: string, init: RequestInit): Promise<{ ok: boolean; status: number; json: Record<string, unknown> }> {
  let res: Response, text: string;
  try { res = await fetch(url, init); text = await res.text(); }
  catch (e) { throw e instanceof TypeError ? new TypeError('인터넷 연결을 확인해 주세요') : e; }
  try { return { ok: res.ok, status: res.status, json: text ? JSON.parse(text) : {} }; }
  catch { throw new Error(`서버 오류 ${res.status}`); }
}
