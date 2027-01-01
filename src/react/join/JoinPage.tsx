// 선수 등록(/join/?k=초대코드) — 방장봇 입장 인사의 링크로 온 새 팀원이 직접 적는다. 등록하면 바로 팀원이 된다.
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState, type ReactNode } from 'react';
import { adminJoinCode, joinTeam } from '../../lib/api';
import { kakaoUrl, session } from '../../lib/auth';
import { FOOT_OPTIONS } from '../../lib/card';
import { joinText } from '../../lib/kakao';
import type { Player } from '../../lib/types';
import { ovr } from '../../lib/stats';
import { href } from '../../lib/url';
import CopySheet from '../kakao/CopySheet';
import FirstStats from '../player/FirstStats';
import KakaoButton from '../shell/KakaoButton';
import { POS_OPTIONS } from '../squad/model';
import ThemeRoot from '../ThemeRoot';
import { Loading, Section, Seg } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';

function AdminView({ fields }: { fields: ReactNode }) {
  const [code, setCode] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [open, setOpen] = useState(false);
  useEffect(() => { adminJoinCode().then(setCode).catch((e) => setErr((e as Error).message)); }, []);
  return (
    <div className="stack">
      <a className="back" href={href('/squad/')}>명단</a>
      <Section title="선수 등록 링크" admin>
        <p className="muted">이 링크로 들어온 사람은 승인 없이 바로 팀원이 됩니다. 새 팀원에게만 보내 주세요.</p>
        {err ? <p className="err" role="alert">{err}</p> : <div className="bar"><Button label="등록 안내 복사" variant="primary" size="lg" isDisabled={!code} onClick={() => setOpen(true)} /></div>}
      </Section>
      <Section title="새 팀원이 보는 화면" admin>
        <p className="muted">미리보기라 등록되지 않습니다. 새 팀원은 카카오로 로그인한 뒤 이 화면을 봅니다.</p>
        {fields}
        <Button label="등록" variant="primary" size="lg" isDisabled />
      </Section>
      <CopySheet title="등록 안내" label="새 팀원에게 보낼 글" open={open} onClose={() => setOpen(false)} text={open && code ? joinText(`${location.origin}${href(`/join/?k=${code}`)}`) : ''} />
    </div>
  );
}

function Page() {
  const me = useMeInfo();
  const admin = useAdmin();
  const { data } = useData();
  const [key] = useState(() => new URLSearchParams(location.search).get('k') ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pos, setPos] = useState<Player['pos']>('');
  const [foot, setFoot] = useState<string>(FOOT_OPTIONS[0]);
  const [birth, setBirth] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // 카톡 이름이 한글 이름이면 미리 채운다
  useEffect(() => { const n = session()?.nick?.trim() ?? ''; if (/^[가-힣]{2,5}$/.test(n)) setName((v) => v || n); }, [me.login]);

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true); setErr('');
    try { await fn(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const save = () => run(() => joinTeam({ code: key, name, phone, pos, foot, birth: birth ? Number(birth) : null }));

  const fields = (<>
      <TextInput label="이름" size="lg" autoComplete="name" value={name} onChange={setName} />
      <TextInput label="연락처" description="팀원에게만 보임" size="lg" type="tel" autoComplete="tel" placeholder="010-0000-0000" value={phone} onChange={setPhone} />
      <div className="field"><span>선호 포지션</span><Seg label="선호 포지션" fill value={pos} onChange={setPos} options={POS_OPTIONS} /></div>
      <div className="field"><span>주발</span><Seg label="주발" fill value={foot} onChange={setFoot} options={FOOT_OPTIONS.map((x) => ({ value: x, label: x }))} /></div>
      <TextInput label="출생 연도" description="관리자에게만 보임. 비워도 됩니다" size="lg" inputMode="numeric" placeholder="1995" value={birth} onChange={(v) => setBirth(v.replace(/\D/g, '').slice(0, 4))} />
  </>);

  // 관리자는 메뉴에서 들어와 새 팀원이 보는 화면을 확인하고 링크를 보낸다
  if (admin) return <AdminView fields={fields} />;
  if (me.num != null) {
    const mine = data && !data.limited ? data.players.find((p) => p.num === me.num) : null;
    if (!mine) return <Loading />;
    if (ovr(mine) === 0) return <Section title="처음 능력치"><p>{mine.name} 선수로 등록했습니다.</p><FirstStats players={data!.players} /></Section>;
    return (
      <Section title="선수 등록 완료">
        <p>{mine.name} 선수로 등록되어 있습니다.</p>
        <div className="bar"><Button label="홈" variant="primary" size="lg" href={href('/')} /><Button label="내 선수 페이지" size="lg" href={href(`/squad/${me.num}/`)} /></div>
      </Section>
    );
  }
  if (!key) return <Section title="선수 등록"><p className="muted">단톡방 입장 인사의 링크로 들어와 주세요. 이미 명단에 있으면 오른쪽 위에서 로그인하고 이름을 고르면 됩니다.</p></Section>;
  if (!me.login) return (
    <Section title="선수 등록">
      <p className="muted">카카오로 로그인하고 정보를 적으면 바로 등록됩니다.</p>
      <KakaoButton busy={busy} onClick={() => run(async () => { location.assign(await kakaoUrl(location.href)); })} />
      {err && <p className="err" role="alert">{err}</p>}
    </Section>
  );
  return (
    <Section title="선수 등록">
      {fields}
      <Button label="등록" variant="primary" size="lg" isLoading={busy} isDisabled={!name.trim() || !phone.trim()} onClick={save} />
      {err && <p className="err" role="alert">{err}</p>}
    </Section>
  );
}
export default function JoinPage() { return <ThemeRoot><Page /></ThemeRoot>; }
