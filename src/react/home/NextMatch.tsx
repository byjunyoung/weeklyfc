// 홈의 「다음 경기」 — 저장된 경기 가운데 오늘이거나 앞으로 치를 것. 내 팀을 먼저 알려 준다.
// 관리자에게는 경기가 없을 때 등록, 있을 때 공지 버튼이 붙는다.
import { Button } from '@astryxdesign/core/Button';
import { AdminButton } from '../admin';
import { guestLabel, matchLabel, peopleOf, planText, vestOf } from '../../lib/matches';
import type { Match, Plan } from '../../lib/types';
import { href } from '../../lib/url';
import SubscribeLink from '../calendar/SubscribeLink';
import { messageLink } from '../kakao/messages';
import { Section } from '../ui';

export default function NextMatch({ m, plan, me, today, admin }: { m: Match | null; plan: Plan | null; me: number | null; today: string; admin: boolean }) {
  // 캘린더에만 있는 경기 — 팀은 아직 없다
  if (plan) return (
    <Section title={plan.date === today ? '오늘 경기' : '다음 경기'} aside={<SubscribeLink />}>
      <div>
        <p><b>{matchLabel(plan.date, Number(today.slice(0, 4)))}</b></p>
        <p className="muted">{planText(plan)}</p>
      </div>
      {admin && <AdminButton label="경기 등록" size="lg" href={href('/matches/new/')} />}
    </Section>
  );
  if (!m) return admin ? (
    <Section title="다음 경기">
      <p className="muted">등록된 경기가 없습니다.</p>
      <AdminButton label="경기 등록" size="lg" href={href('/matches/new/')} />
    </Section>
  ) : null;
  const mine = me == null ? null : m.lineup.find((t) => t.members.some((x) => x.num === me));
  const people = peopleOf(m);
  return (
    <Section title={m.date === today ? '오늘 경기' : '다음 경기'} aside={<a href={href(`/matches/scenes/?id=${m.id}`)}>팀 전체</a>}>
      <div>
        <p><b>{matchLabel(m.date, Number(today.slice(0, 4)))}{m.opponent ? ` ${m.opponent}전` : ''}</b></p>
        <p className="muted">{[planText(m), `${people}명`].filter(Boolean).join(' · ')}</p>
      </div>
      {mine && <div className="team">
        <p className="team-head">{!m.opponent && <span className="vest" style={{ background: vestOf(mine.vest).color }} aria-hidden="true" />}<b>{m.opponent ? '참가 명단에 있습니다' : `내 팀은 ${vestOf(mine.vest).label}`}</b></p>
        {!m.opponent && <p className="team-names">{mine.members.map((x) => (x.num == null ? guestLabel(x.name) : x.name)).join(', ')}</p>}
      </div>}
      {admin && <AdminButton label="경기 공지" size="lg" href={href(messageLink(m.id, 'notice'))} />}
    </Section>
  );
}
