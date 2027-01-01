// src/react/matches/MatchesApp.tsx — 지난 경기 목록. 계산은 lib/matches.ts(순수), 여기는 배선과 화면만.
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useEffect, useState } from 'react';
import { AdminButton } from '../admin';
import { fetchMyFeedbackList, fetchSceneCounts, type GotScene } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import { MARKS, gotUrl, markOf, type Mark } from '../../lib/scenes';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { playedBy } from '../home/model';
import { Loading, Section, Seg } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { useNotices } from '../useNotices';
import { Pick } from '../scenes/MarkPick';
import GotList from './GotList';
import { MatchItem } from './MatchItem';

function Matches() {
  const { data } = useData();
  const admin = useAdmin();
  // 내가 볼 수 있는 피드백 개수. 못 읽으면 개수만 안 보인다.
  const [counts, setCounts] = useState<Record<number, number>>({});
  const me = useMeInfo();
  const { fresh } = useNotices();
  // ?mine=1 은 받은 피드백 전부, ?played=1 은 내가 뛴 경기만. 홈과 내 선수에서 온다.
  const [view, setView] = useState<'all' | 'mine' | 'played'>('all');
  const [got, setGot] = useState<GotScene[] | null>(null);
  const mine = view === 'mine';
  const [kind, setKind] = useState<Mark>('');   // 받은 피드백을 한 유형만
  const pickKind = (v: Mark) => { setKind(v); history.replaceState(history.state, '', href(gotUrl(v))); };
  useEffect(() => { const q = new URLSearchParams(location.search); setKind(markOf(q.get('type'))); setView(q.get('mine') === '1' ? 'mine' : q.get('played') === '1' ? 'played' : 'all'); }, []);
  useEffect(() => {
    let live = true;
    setGot(null);
    if (mine) fetchMyFeedbackList().then((r) => { if (live) setGot(r); }).catch(() => { if (live) setGot([]); });
    return () => { live = false; };
  }, [mine, me.login, me.num]);
  useEffect(() => { let live = true; fetchSceneCounts().then((r) => { if (live) setCounts(r); }).catch(() => {}); return () => { live = false; }; }, [me.login, me.num]);
  if (!data) return <Loading />;
  const matches = data.matches ?? [];
  const year = Number(seoulToday().slice(0, 4));
  const rec = M.record(matches);
  if (mine) {
    if (!got) return <Loading />;
    const some = MARKS.filter((k) => k === kind || got.some((s) => s.mark === k));
    const shown = kind ? got.filter((s) => s.mark === kind) : got;
    const unread = shown.filter((s) => s.fresh), read = shown.filter((s) => !s.fresh);
    return (
      <div className="stack">
        <div className="panel-head"><h2>받은 피드백{shown.length > 0 && ` ${shown.length}개`}</h2><a href={href('/matches/')}>전체 경기</a></div>
        {got.length === 0 && <EmptyState title="받은 피드백이 없습니다" description={me.num == null ? '로그인하고 이름을 고르면 보입니다.' : '나를 지정한 피드백이 등록되면 보입니다.'} />}
        {got.length > 0 && some.length > 0 && <Pick label="유형" words options={some} value={kind} onPick={pickKind} />}
        {got.length > 0 && shown.length === 0 && <p className="muted">이 유형의 피드백이 없습니다.</p>}
        {unread.length > 0 && <Section title={`안 읽음 ${unread.length}개`}><GotList list={unread} year={year} /></Section>}
        {[...new Set(read.map((s) => s.match))].map((id) => {
          const list = read.filter((s) => s.match === id);
          return <Section key={id} title={M.matchLabel(list[0].date, year)}><GotList list={list} year={year} dated={false} /></Section>;
        })}
      </div>
    );
  }
  // 이름을 고른 사람에게만 보인다. 주소도 같이 바꿔 새로고침하거나 경기를 보고 돌아와도 그대로다.
  const pickView = (v: 'all' | 'played') => { setView(v); history.replaceState(history.state, '', href(v === 'played' ? '/matches/?played=1' : '/matches/')); };
  const filter = me.num != null && matches.length > 0 && <Seg label="경기 보기" value={view} onChange={pickView} options={[{ value: 'all', label: '전체' }, { value: 'played', label: '내가 뛴 경기' }]} />;
  if (view === 'played') {
    const list = me.num == null ? [] : playedBy(matches, me.num);
    return (
      <div className="stack">
        {filter || <div className="panel-head"><h2>내가 뛴 경기</h2><a href={href('/matches/')}>전체 경기</a></div>}
        {list.length > 0 && <p className="muted">{list.length}경기</p>}
        {list.length === 0 && <EmptyState title="뛴 경기가 없습니다" description={me.num == null ? '로그인하고 이름을 고르면 보입니다.' : '라인업에 이름이 있는 경기가 보입니다.'} />}
        <div className="match-grid">{list.map((m) => <MatchItem key={m.id} m={m} year={year} note={counts[m.id] ? `피드백 ${counts[m.id]}개` : ''} fresh={fresh[m.id]} />)}</div>
      </div>
    );
  }
  return (
    <div className="stack">
      {admin && <div className="bar"><AdminButton label="경기 등록" size="lg" href={href('/matches/new/')} /></div>}
      {filter}
      {rec.played > 0 && <p>상대팀 전적 <b>{rec.w}승 {rec.d}무 {rec.l}패</b> <span className="muted">득점 {rec.gf}, 실점 {rec.ga}</span></p>}
      {matches.length === 0 && <EmptyState title="아직 저장된 경기가 없습니다" description="관리자가 팀 짜기에서 저장하면 여기에 쌓입니다." />}
      <div className="match-grid">{matches.map((m) => <MatchItem key={m.id} m={m} year={year} note={counts[m.id] ? `피드백 ${counts[m.id]}개` : ''} fresh={fresh[m.id]} />)}</div>
    </div>
  );
}

export default function MatchesApp() {
  return <ThemeRoot><Matches /></ThemeRoot>;
}
