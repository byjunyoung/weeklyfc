// 폰 푸시 켜고 끄기. 아이폰은 홈 화면에 추가한 포털에서만 된다(iOS 16.4부터).
import { rpc } from './api.ts';
import { detectInApp } from './inapp.ts';
import { href } from './url.ts';

const KEY: string = import.meta.env?.PUBLIC_PUSH_KEY ?? '';   // 서명 공개 키(.env). 비면 푸시 줄이 안 보인다
/** none 은 이 브라우저로는 못 받는다, install 은 홈 화면에 추가하면 된다, inapp 은 카톡 같은 앱 안의 브라우저. */
export type PushState = 'hidden' | 'none' | 'install' | 'inapp' | 'blocked' | 'off' | 'on';

export function pushSupport(ua: string, touch: number, has: boolean, permission: string): Exclude<PushState, 'hidden' | 'on'> {
  if (detectInApp(ua)) return 'inapp';
  if (!has) return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && touch > 1) ? 'install' : 'none';
  return permission === 'denied' ? 'blocked' : 'off';
}

const current = async (): Promise<PushSubscription | null> => (await (await navigator.serviceWorker.getRegistration(href('/')))?.pushManager.getSubscription()) ?? null;
async function save(s: PushSubscription): Promise<void> {
  const j = s.toJSON();
  await rpc('push_on', { p_endpoint: s.endpoint, p_p256dh: j.keys?.p256dh ?? '', p_auth: j.keys?.auth ?? '' });
}

/** 지금 상태. 켜져 있으면 지금 로그인한 사람 것으로 다시 남긴다. */
export async function pushState(): Promise<PushState> {
  if (!KEY) return 'hidden';
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const s = pushSupport(navigator.userAgent, navigator.maxTouchPoints, has, has ? Notification.permission : '');
  if (s !== 'off') return s;
  const sub = await current();
  if (!sub) return 'off';
  await save(sub);
  return 'on';
}

/** 누른 순간에 불러야 한다(브라우저가 그때만 허락을 묻는다). */
export async function pushOn(): Promise<PushState> {
  const p = await Notification.requestPermission();
  if (p !== 'granted') return p === 'denied' ? 'blocked' : 'off';
  await navigator.serviceWorker.register(href('/sw.js'), { scope: href('/') });
  const reg = await navigator.serviceWorker.ready;
  await save(await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: KEY }));
  return 'on';
}

export async function pushOff(): Promise<PushState> {
  const sub = 'serviceWorker' in navigator ? await current() : null;
  if (sub) { await rpc('push_off', { p_endpoint: sub.endpoint }); await sub.unsubscribe(); }
  return 'off';
}
