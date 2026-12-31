// 받은 피드백과 댓글을 메일로 알린다(2027-01-01). DB 가 받을 사람과 글을 넘기면 한 사람에 한 통씩 보내고, 못 보낸 번호를 돌려준다.
// 비밀값 셋: MAIL_USER · MAIL_PASS(보내는 지메일과 앱 비밀번호), MAIL_KEY(DB 만 부를 수 있게). 포트 25·587 은 Supabase 가 막는다.
import nodemailer from 'npm:nodemailer@7.0.11';

type Item = { num: number; to: string; subject: string; text: string };
const env = (k: string) => Deno.env.get(k) ?? '';

Deno.serve(async (req) => {
  const key = env('MAIL_KEY');
  if (!key || req.headers.get('authorization') !== `Bearer ${key}`) return new Response('no', { status: 401 });
  const items: Item[] = await req.json();
  const user = env('MAIL_USER');
  const smtp = nodemailer.createTransport({ host: env('MAIL_HOST') || 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass: env('MAIL_PASS') }, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000 });
  const failed: number[] = [];
  for (const x of items) {
    try { await smtp.sendMail({ from: { name: 'WEEKLY FC', address: user }, to: x.to, subject: x.subject, text: x.text }); }
    catch (e) { failed.push(x.num); console.error('보내지 못함', x.num, (e as { code?: string }).code); }
  }
  smtp.close();
  return Response.json({ sent: items.length - failed.length, failed });
});
