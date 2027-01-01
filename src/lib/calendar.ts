// 팀원 캘린더 구독 주소. 서버가 사람마다 다른 키를 주고, 캘린더 앱이 그 주소를 때마다 읽어 간다.
import { SUPABASE_KEY, SUPABASE_URL } from './backend.ts';
import { detectInApp, escapeUrl } from './inapp.ts';

export const feedUrl = (key: string): string => `${SUPABASE_URL}/rest/v1/rpc/calendar_feed?k=${key}&apikey=${SUPABASE_KEY}`;
const webcal = (key: string): string => feedUrl(key).replace(/^https?:/, 'webcal:');
const isApple = (ua: string): boolean => /iPhone|iPad|iPod|Macintosh/.test(ua);
/** 구독 창을 여는 주소. 애플은 기본 캘린더, 나머지는 구글 캘린더. */
export const openUrl = (key: string, ua: string): string =>
  isApple(ua) ? webcal(key) : `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal(key))}`;
/** 홈페이지의 「캘린더 구독」이 갈 곳. 카톡 같은 앱 안에서는 구독 창이 안 열릴 수 있어 바깥 브라우저의 안내 화면으로 보낸다. page = 안내 화면 전체 주소. */
export function subscribeUrl(key: string, ua: string, page: string): string {
  const to = `${page}?k=${key}`, app = detectInApp(ua);
  if (app) return escapeUrl(app, to) ?? to;
  return isApple(ua) ? webcal(key) : to;
}
