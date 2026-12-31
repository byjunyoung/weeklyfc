// 폰 푸시를 보낸다(2027-01-01). DB 가 받을 기기와 글을 넘기면 하나씩 보내고, 없어진 기기 주소를 돌려준다. DB 는 건드리지 않는다.
// 비밀값 셋: VAPID_PUBLIC · VAPID_PRIVATE(웹 푸시 서명), PUSH_KEY(DB 만 부를 수 있게).
import webpush from 'npm:web-push@3.6.7';

type Item = { endpoint: string; p256dh: string; auth: string; title: string; url: string; tag: string };
const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  const key = env('PUSH_KEY');
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return new Response('no', { status: 401 });
  const items: Item[] = await req.json();
  webpush.setVapidDetails('https://byjunyoung.github.io/weekly-fc/', env('VAPID_PUBLIC'), env('VAPID_PRIVATE'));
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(items.map(async (x) => {
    try {
      await webpush.sendNotification({ endpoint: x.endpoint, keys: { p256dh: x.p256dh, auth: x.auth } },
        JSON.stringify({ title: x.title, url: x.url, tag: x.tag }), { TTL: 86400, timeout: 10000 });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(x.endpoint);
      else console.error('보내지 못함', new URL(x.endpoint).host, code ?? (e as Error).message);
    }
  }));
  return Response.json({ sent, gone });
});
