// 아직 안 치른 경기의 화면(2027-01-01). 언제 어디서 누구와 뛰는지를 먼저 보인다. 치른 뒤에는 영상과 피드백 화면으로 바뀐다.
import { Icon } from '@astryxdesign/core/Icon';
import { useEffect, useState } from 'react';
import { fetchMyFeedbackList, type GotScene } from '../../lib/api';
import { comingDuty } from '../../lib/kakao';
import * as M from '../../lib/matches';
import { rotationFor } from '../../lib/rotation';
import type { Data, Match } from '../../lib/types';
import { href } from '../../lib/url';
import { Face } from '../ui';
import { useMeInfo } from '../useMe';
import MatchInfo from './MatchInfo';

const mapUrl = (place: string) => `https://map.kakao.com/link/search/${encodeURIComponent(place)}`;

/** 가장 최근 경기에서 받은 피드백. 뛰기 전에 한 번 더 보고 가게 한다. */
function LastFeedback({ me }: { me: number }) {
  const [got, setGot] = useState<GotScene[]>([]);
  useEffect(() => {
    let live = true;
    setGot([]);
    fetchMyFeedbackList().then((r) => { if (live) setGot(M.latestOf(r)); }).catch(() => {});   // 못 읽으면 줄만 안 보인다
    return () => { live = false; };
  }, [me]);
  const first = got.find((s) => s.fresh) ?? got[0];
  if (!first) return null;
  return (
    <a className="panel post-strip" href={href(`/matches/scenes/?id=${first.match}&s=${first.id}`)}>
      <b>받은 피드백</b><span>{M.matchLabel(first.date)} 경기 · {got.length}개</span><Icon icon="chevronRight" size="sm" color="secondary" />
    </a>
  );
}

export default function BeforeMatch({ m, data }: { m: Match; data: Data }) {
  const me = useMeInfo();
  const [y, mo] = m.date.split('-').map(Number);
  const duty = rotationFor(data.players, data.rotation, y, mo), who = [duty.p1, duty.p2].filter((n) => n && n !== '-'), come = comingDuty(m, who);
  const ext = M.isExternal(m);
  const isMine = (t: Match['lineup'][number]) => me.num != null && t.members.some((x) => x.num === me.num);
  const teams = [...m.lineup].sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const byNum = new Map(data.players.map((p) => [p.num, p]));
  return (<>
    {M.planText(m) && (
      <section className="panel bf-when" aria-label="시간과 구장">
        <p>{m.time && <b>{m.time}</b>}{m.place && <span>{m.place}</span>}</p>
        {m.place && <a className="pill" href={mapUrl(m.place)} target="_blank" rel="noopener">지도</a>}
      </section>
    )}
    {teams.length > 0 && <div className="bf-teams">
      {teams.map((t, i) => {
        const vest = M.vestOf(t.vest), mine = isMine(t);
        return (
          <section key={`${t.vest}-${i}`} className={mine && !ext ? 'panel is-mine' : 'panel'}>
            <div className="team-head">{!ext && <span className="vest" style={{ background: vest.color }} aria-hidden="true" />}<h2>{ext ? '참가 선수' : mine ? `내 팀 ${vest.label}` : vest.label}</h2><span className="muted">{t.members.length}명</span></div>
            <ul className="bf-men">
              {t.members.map((x, k) => {
                const p = x.num == null ? undefined : byNum.get(x.num);
                return <li key={k}>{p ? <Face p={p} /> : <span className="face face-none bf-guest" aria-hidden="true">–</span>}<span className={x.num != null && x.num === me.num ? 'is-me' : undefined}>{x.num == null ? M.guestLabel(x.name) : x.name}</span></li>;
              })}
            </ul>
          </section>
        );
      })}
    </div>}
    {teams.length === 0 && <section className="panel"><p className="muted">팀은 아직 정해지지 않았습니다.</p></section>}
    {who.length > 0 && <section className="panel bf-duty"><b>{mo}월 음료 당번</b><span>{come.length ? come.join(', ') : `${who.join(', ')}${teams.length ? ' (불참)' : ''}`}</span></section>}
    {me.num != null && <LastFeedback me={me.num} />}
    <MatchInfo m={m} data={data} bare />
  </>);
}
