// src/react/matches/MatchesApp.tsx — 지난 경기 목록. 계산은 lib/matches.ts(순수), 여기는 배선과 화면만.
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useEffect, useState } from 'react';
import { AdminButton } from '../admin';
import { fetchMyFeedback, fetchSceneCounts } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { Loading } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { useNotices } from '../useNotices';
import { MatchItem } from './MatchItem';

function Matches() {
  const { data } = useData();
  const admin = useAdmin();
  // 내가 볼 수 있는 피드백 개수. 못 읽으면 개수만 안 보인다.
  const [counts, setCounts] = useState<Record<number, number>>({});
  const me = useMeInfo();
  const { fresh } = useNotices();
  // ?mine=1 — 홈의 「받은 피드백」에서 온 길. 나를 태그한 피드백이 있는 경기만 보인다.
  const [mine, setMine] = useState(false);
  const [got, setGot] = useState<Record<number, number> | null>(null);
  useEffect(() => { setMine(new URLSearchParams(location.search).get('mine') === '1'); }, []);
  useEffect(() => {
    let live = true;
    setGot(null);
    if (mine) fetchMyFeedback().then((r) => { if (live) setGot(r); }).catch(() => { if (live) setGot({}); });
    return () => { live = false; };
  }, [mine, me.login, me.num]);
  useEffect(() => { let live = true; fetchSceneCounts().then((r) => { if (live) setCounts(r); }).catch(() => {}); return () => { live = false; }; }, [me.login, me.num]);
  if (!data) return <Loading />;
  const matches = data.matches ?? [];
  const year = Number(seoulToday().slice(0, 4));
  const rec = M.record(matches);
  if (mine) {
    if (!got) return <Loading />;
    const list = matches.filter((m) => got[m.id]);
    return (
      <div className="stack">
        <div className="panel-head"><h2>받은 피드백</h2><a href={href('/matches/')}>전체 경기</a></div>
        {list.length === 0 && <EmptyState title="받은 피드백이 없습니다" description={me.num == null ? '로그인하고 이름을 고르면 보입니다.' : '나를 지정한 피드백이 등록되면 보입니다.'} />}
        <div className="match-grid">{list.map((m) => <MatchItem key={m.id} m={m} year={year} note={`받은 피드백 ${got[m.id]}개`} fresh={fresh[m.id]} />)}</div>
      </div>
    );
  }
  return (
    <div className="stack">
      {admin && <div className="bar"><AdminButton label="경기 등록" size="lg" href={href('/matches/new/')} /></div>}
      {rec.played > 0 && <p>상대팀 전적 <b>{rec.w}승 {rec.d}무 {rec.l}패</b> <span className="muted">득점 {rec.gf}, 실점 {rec.ga}</span></p>}
      {matches.length === 0 && <EmptyState title="아직 저장된 경기가 없습니다" description="관리자가 팀 짜기에서 저장하면 여기에 쌓입니다." />}
      <div className="match-grid">{matches.map((m) => <MatchItem key={m.id} m={m} year={year} note={counts[m.id] ? `피드백 ${counts[m.id]}개` : ''} fresh={fresh[m.id]} />)}</div>
    </div>
  );
}

export default function MatchesApp() {
  return <ThemeRoot><Matches /></ThemeRoot>;
}
