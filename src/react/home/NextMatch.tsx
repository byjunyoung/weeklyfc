// 홈의 「다음 경기」 — 저장된 경기 가운데 오늘이거나 앞으로 치를 것. 내 팀을 먼저 알려 준다.
import { matchLabel, vestOf } from '../../lib/matches';
import type { Match } from '../../lib/types';
import { href } from '../../lib/url';
import { Section } from '../ui';

export default function NextMatch({ m, me, today }: { m: Match; me: number | null; today: string }) {
  const people = m.lineup.reduce((n, t) => n + t.members.length, 0);
  const mine = me == null ? null : m.lineup.find((t) => t.members.some((x) => x.num === me)) ?? null;
  return (
    <Section title={m.date === today ? '오늘 경기' : '다음 경기'} aside={<a href={href(`/matches/scenes/?id=${m.id}`)}>팀 전체</a>}>
      <p><b>{matchLabel(m.date, Number(today.slice(0, 4)))}{m.opponent ? ` ${m.opponent}전` : ''}</b> <span className="muted">{people}명</span></p>
      {mine && <div className="team">
        <p className="team-head">{!m.opponent && <span className="vest" style={{ background: vestOf(mine.vest).color }} aria-hidden="true" />}<b>{m.opponent ? '참가 명단에 있습니다' : `내 팀은 ${vestOf(mine.vest).label}`}</b></p>
        {!m.opponent && <p className="team-names">{mine.members.map((x) => (x.num == null ? `${x.name}(용병)` : x.name)).join(', ')}</p>}
      </div>}
      {me != null && !mine && people > 0 && <p className="muted">참가 명단에 없습니다.</p>}
    </Section>
  );
}
