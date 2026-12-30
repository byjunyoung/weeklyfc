// 홈 맨 위의 관리자 칸(2026-12-31). 다음에 할 일 하나와 빠진 것 목록. 관리자 모드에서만 보인다.
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { nextMatch, todos } from '../../lib/adminTodo';
import { claimedNums, fetchPhones } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { inviteText } from '../../lib/kakao';
import { matchLabel } from '../../lib/matches';
import type { Data } from '../../lib/types';
import { href } from '../../lib/url';
import CopySheet from '../kakao/CopySheet';
import { messageLink } from '../kakao/messages';
import { Section } from '../ui';

const SHOW = 4;   // 한 줄에 보일 개수. 나머지는 몇 개인지만

export default function AdminTodo({ data }: { data: Data }) {
  const today = seoulToday();
  const [phones, setPhones] = useState<Set<number> | null>(null);
  const [joined, setJoined] = useState<number | null>(null);
  const [invite, setInvite] = useState(false);
  useEffect(() => {
    let live = true;
    fetchPhones().then((r) => { const k = Object.keys(r).map(Number); if (live && k.length) setPhones(new Set(k)); }).catch(() => {});
    claimedNums().then((r) => { if (live) setJoined(data.players.filter((p) => r.includes(p.num)).length); }).catch(() => {});
    return () => { live = false; };
  }, [data.players]);
  const next = nextMatch(data.matches, today);
  const list = todos(data, today, phones);
  const left = joined == null ? 0 : data.players.length - joined;
  return (
    <Section title="관리자 할 일" aside={<a href={href('/stats/')}>통계</a>}>
      <div className="inline-cta">
        <p>{next ? `${matchLabel(next.date, Number(today.slice(0, 4)))} 경기 저장됨` : '다음 경기가 아직 없습니다'}</p>
        {next ? <Button label="경기 공지" variant="primary" href={href(messageLink(next.id, 'notice'))} /> : <Button label="경기 등록" variant="primary" href={href('/matches/new/')} />}
      </div>
      {left > 0 && <div className="inline-cta"><p>포털 로그인 전 {left}명</p><Button label="로그인 안내" onClick={() => setInvite(true)} /></div>}
      {list.length > 0 && <dl className="kv todo">
        {list.map((t) => (
          <div key={t.key}><dt>{t.title}</dt><dd>{t.items.slice(0, SHOW).map((x) => <a key={x.to} href={href(x.to)}>{x.label}</a>)}{t.items.length > SHOW && <span className="muted">외 {t.items.length - SHOW}</span>}</dd></div>
        ))}
      </dl>}
      <CopySheet title="로그인 안내" open={invite} onClose={() => setInvite(false)} text={invite ? inviteText(location.origin + href('/?login=1')) : ''} />
    </Section>
  );
}
