// 상단바 오른쪽 — 로그인(이메일 코드)·이름 차지·관리자 버튼, 토스트(window.wfcToast).
// 2026-09-24 본인인증: 자칭 "나" 고르기와 관리자 PIN 을 걷고 로그인으로 바꿨다. 설계: specs/2026-09-24-email-auth-design.md
// 2026-11-01 잘못 고름: 이름을 누르면 바로 차지하던 걸 "이 선수가 맞나요?" 한 번 더 묻게 하고, 「내 계정」에서 한 번은 직접 바꾼다.
// 2026-11-13 본인 확인: 그 확인 단계에서 선수의 등록 전화번호 뒤 4자리를 넣어야 고른다(고르면 팀 연락처가 열려서). 설계: specs/2026-11-13-claim-phone-check-design.md
// 2026-12-31 카카오 로그인: 서버에서 켜져 있을 때만 이메일 칸 위에 버튼이 나온다. 다녀오면 finishKakao 가 이어받는다.
// 옛 화면이 듣는 wfc:me · wfc:admin 은 auth.ts 가 계속 보낸다. 홈 「라커룸」 빈 자리는 wfc:open-me 로 이 창을 연다.
import { Button } from '@astryxdesign/core/Button';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState, type ReactNode } from 'react';
import { changeClaim, claim, claimedNums, refreshMe } from '../../lib/api';
import { adminOn, cachedMe, finishKakao, kakaoReady, kakaoUrl, logout, sendCode, setAdminOn, verifyCode } from '../../lib/auth';
import ThemeRoot from '../ThemeRoot';
import { Sheet, useNotify } from '../ui';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { adminLabel, meLabel, pickOrder } from './labels';
import { href } from '../../lib/url';

type Step = 'email' | 'code' | 'claim' | 'account' | 'change';

function Actions() {
  const notify = useNotify();
  const { data } = useData();
  const players = data?.players ?? [];
  const me = useMeInfo();
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [kakao, setKakao] = useState(false); // 서버에서 카카오 로그인을 켰나
  const [taken, setTaken] = useState<number[]>([]);
  const [pick, setPick] = useState<number | null>(null); // 고른 이름 — 확인 누르기 전
  const [last4, setLast4] = useState(''); // 고른 선수 전화번호 뒤 4자리 — 본인 확인

  // 페이지마다 한 번 서버에서 다시 읽는다 — 다른 기기에서 차지했거나 관리자가 풀었으면 여기서 맞춰진다.
  // 카카오에서 막 돌아온 화면이면 그 로그인부터 마친다.
  useEffect(() => {
    finishKakao().then(async (back) => {
      const m = await refreshMe().catch(() => null);
      if (back && m) await signedIn(m);
      // 단톡방 로그인 안내 링크(?login=1) — 아직 로그인이나 이름 선택이 남은 사람에게만 창을 연다
      const u = new URL(location.href);
      if (u.searchParams.has('login')) {
        u.searchParams.delete('login'); history.replaceState(history.state, '', u);
        if (!back && !cachedMe().num) openFlow();
      }
    }).catch((e) => { setErr((e as Error).message); setStep('email'); kakaoReady().then(setKakao); setOpen(true); });
  }, []);
  useEffect(() => {
    const read = () => setOn(adminOn());
    read();
    window.addEventListener('wfc:admin', read);
    return () => window.removeEventListener('wfc:admin', read);
  }, []);

  const openFlow = () => {
    setErr(null); setPick(null);
    const m = cachedMe();
    const s: Step = !m.login ? 'email' : m.num ? 'account' : 'claim';
    setStep(s);
    if (s === 'email') kakaoReady().then(setKakao);
    if (s === 'claim') claimedNums().then(setTaken).catch(() => {});
    setOpen(true);
  };
  useEffect(() => {
    window.addEventListener('wfc:open-me', openFlow);
    return () => window.removeEventListener('wfc:open-me', openFlow);
  }, []);

  // 옛 화면의 toast()(src/lib/html.ts)가 부르는 다리.
  useEffect(() => {
    const w = window as unknown as { wfcToast?: (m: string) => void };
    w.wfcToast = (m: string) => { notify.ok(m); };
    return () => { delete w.wfcToast; };
  }, [notify]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setErr(null);
    try { await fn(); } catch (e) { setErr((e as Error).message || '연결에 실패했습니다'); } finally { setBusy(false); }
  };
  // 로그인 직후 — 이름을 고른 사람은 끝, 처음이면 이름 선택으로.
  const signedIn = async (m: { num?: number | null; name?: string | null }) => {
    if (m.num) { setOpen(false); notify.ok(`${m.name ?? ''} 로그인`); return; }
    setTaken(await claimedNums().catch(() => [])); setStep('claim'); setOpen(true);
  };
  const onKakao = () => run(async () => { location.assign(await kakaoUrl(location.href)); });
  const onSend = () => run(async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error('이메일 주소를 확인해 주세요');
    await sendCode(email);
    setCode(''); setStep('code');
  });
  const onVerify = () => run(async () => {
    if (!/^\d{6}$/.test(code.trim())) throw new Error('메일로 온 6자리 숫자를 넣어 주세요');
    await verifyCode(email, code);
    await signedIn(await refreshMe());
  });
  const onClaim = (num: number) => run(async () => {
    if (!/^\d{4}$/.test(last4)) throw new Error('전화번호 뒤 4자리를 넣어 주세요');
    const m = step === 'change' ? await changeClaim(num, last4) : await claim(num, last4);
    setOpen(false); setPick(null);
    notify.ok(`${m.name ?? ''}(으)로 ${step === 'change' ? '바꿨습니다' : '등록했습니다'}`);
  });
  const toChange = () => {
    setErr(null); setPick(null); setStep('change');
    claimedNums().then(setTaken).catch(() => {});
  };
  const onLogout = () => run(async () => { await logout(); setOpen(false); });

  const label = !me.login ? '로그인' : me.num ? meLabel(players, me.num) : '이름 선택';
  const toggleAdmin = () => { setAdminOn(!on); notify.ok(on ? '관리자 모드를 껐습니다' : '관리자 모드를 켰습니다'); };
  const adminMenu = [
    { label: adminLabel(on), onClick: toggleAdmin },
    { label: '통계', onClick: () => { if (!on) setAdminOn(true); location.href = href('/stats/'); } },
    { type: 'divider' as const },
    { label: '내 계정', onClick: openFlow },
  ];
  const title = step === 'email' || step === 'code' ? '로그인' : step === 'claim' ? '이름 선택' : step === 'change' ? '선수 변경' : '내 계정';
  const picked = pick == null ? null : players.find((p) => p.num === pick) ?? null;
  const choosing = step === 'claim' || step === 'change';

  const foot: ReactNode = step === 'email' ? <Button label="코드 전송" variant="primary" size="lg" isLoading={busy} onClick={onSend} />
    : step === 'code' ? <>
      <Button label="이메일 변경" size="lg" isDisabled={busy} onClick={() => { setStep('email'); setErr(null); }} />
      <Button label="확인" variant="primary" size="lg" isLoading={busy} onClick={onVerify} />
    </>
    : choosing && picked ? <>
      <Button label="다시 선택" size="lg" isDisabled={busy} onClick={() => { setPick(null); setErr(null); }} />
      <Button label="확인" variant="primary" size="lg" isLoading={busy} isDisabled={last4.length !== 4} onClick={() => onClaim(picked.num)} />
    </>
    : step === 'change' ? <Button label="이전" size="lg" isDisabled={busy} onClick={() => { setStep('account'); setErr(null); }} />
    : <Button label="로그아웃" size="lg" isLoading={busy} onClick={onLogout} />;

  return (
    <>
      {/* 관리자는 이름을 누르면 작은 메뉴(관리자 전환·통계·내 계정). 관리자 모드가 켜져 있으면 버튼이 채워진다. 팀원은 바로 내 계정 창. */}
      {me.admin
        ? <DropdownMenu button={{ label: on ? `${label} · 관리자` : label, variant: on ? 'primary' : 'secondary', id: 'me-btn' }} items={adminMenu} alignment="end" />
        : <Button label={label} id="me-btn" onClick={openFlow} />}

      <Sheet title={title} isOpen={open} onClose={() => setOpen(false)} footer={foot}>
        {step === 'email' && (
          <>
            {kakao && (
              <button type="button" className="kakao-btn" id="kakao-login" disabled={busy} onClick={onKakao}>
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#000" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.4.3.7.6.5l4.3-2.8c.5 0 .9.1 1.4.1 5.5 0 10-3.5 10-8S17.5 3 12 3z" /></svg>
                카카오 로그인
              </button>
            )}
            <p className="muted">{kakao ? '또는 이메일로' : '이메일로'} 6자리 코드를 보내 드립니다. 티어 대결과 등번호 변경은 로그인해야 할 수 있습니다.</p>
            <TextInput key="email" label="이메일" type="email" inputMode="email" autoComplete="email" size="lg" hasAutoFocus={!kakao} value={email} onChange={setEmail} onEnter={onSend} />
          </>
        )}
        {step === 'code' && (
          <>
            <p className="muted">{email.trim()} 주소로 보낸 6자리 코드를 넣어 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.</p>
            <TextInput key="code" label="6자리 코드" inputMode="numeric" autoComplete="one-time-code" placeholder="000000" size="lg" hasAutoFocus
              value={code} onChange={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} onEnter={onVerify} />
          </>
        )}
        {choosing && picked && (
          <div className="stack-sm" id="me-confirm">
            <p className="who"><b>{picked.jersey}</b> {picked.name}</p>
            <p className="muted">{step === 'change'
              ? `${me.name ?? ''}에서 ${picked.name}(으)로 바꿉니다. 지금까지 한 대결 판정도 ${picked.name} 이름으로 옮겨집니다. 직접 바꾸기는 한 번뿐입니다.`
              : '이 선수가 맞나요? 대결 판정이 이 이름으로 남습니다.'}</p>
            <TextInput label="등록된 전화번호 뒤 4자리" inputMode="numeric" autoComplete="off" placeholder="0000" size="lg" hasAutoFocus
              value={last4} onChange={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))} onEnter={() => onClaim(picked.num)} />
          </div>
        )}
        {choosing && !picked && (
          <>
            <p className="muted">{step === 'change'
              ? '진짜 내 이름을 고르세요. 흐린 이름은 이미 다른 사람이 골랐습니다.'
              : '명단에서 본인을 고르세요. 흐린 이름은 이미 다른 사람이 골랐습니다. 내 이름이 흐리면 누가 잘못 골랐을 수 있으니 관리자에게 알려 주세요. 전에 이메일로 로그인해 이름을 골랐다면 로그아웃하고 그 이메일로 로그인해 주세요.'}</p>
            <div className="chips" id="me-list">
              {pickOrder(players).map((p) => (
                <button type="button" className="chip" key={p.num} disabled={busy || taken.includes(p.num)} onClick={() => { setPick(p.num); setLast4(''); }}><span className="muted">{p.jersey}</span> {p.name}</button>
              ))}
            </div>
          </>
        )}
        {step === 'account' && (
          <>
            <p className="who"><b>{players.find((p) => p.num === me.num)?.jersey ?? me.num}</b> {me.name}</p>
            <p className="muted">{me.email}</p>
            {me.num != null && <Button label="내 선수 페이지" href={href(`/squad/${me.num}/`)} />}
            {me.canChange
              ? <Button label="선수 변경" variant="ghost" id="me-change" onClick={toChange} />
              : <p className="muted">이름은 이미 한 번 바꿨습니다. 또 바꾸려면 관리자에게 알려 주세요.</p>}
          </>
        )}
        {err && <p className="err" id="login-err" role="alert">{err}</p>}
      </Sheet>
    </>
  );
}

export default function TopbarActions() {
  return <ThemeRoot><Actions /></ThemeRoot>;
}
