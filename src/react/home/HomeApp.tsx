// 홈(2026-12-30 다시 설계). 최근 경기 영상, 나에게 온 피드백, 내 선수를 먼저 보인다. 봉사와 티어 대결은 맨 아래에 작게 둔다.
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { fetchFeedbackRank, fetchMyFeedbackList, fetchPosts, fetchStatHistory, type GotScene, type Post, type RankRow } from '../../lib/api';
import { tierByNum } from '../../lib/card';
import { change, series } from '../../lib/history';
import { seoulToday } from '../../lib/html';
import { isPast } from '../../lib/matches';
import { MARKS, gotUrl } from '../../lib/scenes';
import { ovr } from '../../lib/stats';
import { tierRows } from '../../lib/tier';
import type { StatLogRow } from '../../lib/types';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section, Sheet } from '../ui';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { useNotices } from '../useNotices';
import { MatchItem } from '../matches/MatchItem';
import { MarkFace, SAY } from '../scenes/MarkPick';
import { useAdmin } from '../useAdmin';
import { nextMatch, nextPlan } from '../../lib/adminTodo';
import ActivityPanel from './Activity';
import AdminTodo from './AdminTodo';
import { attendance, dutyMonths, myDuty, type Attendance } from './model';
import NextMatch from './NextMatch';

const JoinRows = ({ rows }: { rows: Attendance['rows'] }) => (
  <ol className="rows">
    {rows.map((x) => (
      <li key={x.num}><a className="row join-row" href={href(`/squad/${x.num}/`)}><span className="muted">{x.rank}</span><b>{x.name}</b><span className="row-end">{x.count}회</span></a></li>
    ))}
  </ol>
);

function Home() {
  const { data } = useData();
  const me = useMeInfo();
  const admin = useAdmin();
  const { fresh } = useNotices();
  const [hist, setHist] = useState<StatLogRow[] | null>(null);
  const [got, setGot] = useState<GotScene[]>([]);
  useEffect(() => {
    let live = true;
    setGot([]);
    if (me.num != null) fetchMyFeedbackList().then((r) => { if (live) setGot(r); }).catch(() => {});
    return () => { live = false; };
  }, [me.num]);
  useEffect(() => {
    if (me.num == null) { setHist(null); return; }
    fetchStatHistory(me.num).then(setHist).catch(() => setHist([]));
  }, [me.num]);

  const [joinAll, setJoinAll] = useState(false);
  const [top, setTop] = useState<RankRow[] | null>(null);
  useEffect(() => {
    let live = true;
    setTop(null);
    if (me.num != null || admin) fetchFeedbackRank().then((r) => { if (live) setTop(r); }).catch(() => { if (live) setTop([]); });
    return () => { live = false; };
  }, [me.num, admin]);

  // 최근 한 달 안의 공지 하나. 못 읽으면 줄만 안 보인다.
  const [post, setPost] = useState<Post | null>(null);
  useEffect(() => {
    let live = true;
    setPost(null);
    if (me.num != null || admin) fetchPosts().then((r) => { if (live) setPost(r.find((p) => p.recent) ?? null); }).catch(() => {});
    return () => { live = false; };
  }, [me.num, admin]);

  if (!data) return <Loading />;
  const mine = data.players.find((p) => p.num === me.num);
  const rank = mine ? tierRows(data.players, 'ovr').flatMap((r) => r.players).findIndex((p) => p.num === mine.num) + 1 : 0;
  const wk = mine && hist ? change(series(hist, mine, 'ovr'), Date.now(), 7) : 0;
  const today = seoulToday(), year = Number(today.slice(0, 4));
  const next = nextMatch(data.matches, today);
  const [last, ...past] = data.matches.filter((m) => isPast(m, today));
  const join = attendance(data.matches.filter((m) => m.date <= today), data.players);
  const total = got.length;
  const kinds = MARKS.map((k) => ({ k, n: got.filter((s) => s.mark === k).length })).filter((x) => x.n > 0);
  const unread = Object.values(fresh).reduce((n, k) => n + k, 0);
  const duty = dutyMonths(data, new Date());
  const turn = mine ? myDuty(data, mine.name, new Date()) : null;

  return (
    <div className="stack">
      {post && <a className="panel post-strip" href={href(`/posts/?id=${post.id}`)}><b>공지</b><span>{post.title}</span>{post.fresh && <Badge variant="info" label="NEW" />}</a>}
      <NextMatch m={next} plan={nextPlan(data, today)} me={me.num ?? null} today={today} admin={admin} />
      {admin && <AdminTodo data={data} />}
      <div className="home-matches">
        <div className="home-top">
          <div className="stack">
          <Section title="내 선수">
            {mine ? (<>
              <a className="row" href={href(`/squad/${mine.num}/`)}>
                <Face p={mine} size={44} />
                <b>{mine.name}</b>
                <span className="row-end">{ovr(mine) > 0
                  ? `${tierByNum(data.players).get(mine.num) ?? ''} 티어 · ${rank}위${wk ? ` · 이번 주 ${wk > 0 ? '+' : '−'}${Math.abs(wk)}` : ''}`
                  : '능력치 없음'}</span>
              </a>
              <dl className="kv">
                {total > 0 && <div className="kv-go"><dt>받은 피드백</dt><dd><a href={href(gotUrl())}>{unread > 0 ? <><b>안 읽음 {unread}개</b> / {total}개</> : `${total}개`}</a></dd></div>}
                {kinds.length > 0 && <div><dt>유형별</dt><dd className="kinds">{kinds.map(({ k, n }) => <a key={k} className="chip" href={href(gotUrl(k))} aria-label={`${SAY[k]} ${n}개`}><MarkFace mark={k} />{n}</a>)}</dd></div>}
                {join && <div><dt>{join.year}년 참가</dt><dd>{join.rows.find((x) => x.num === mine.num)?.count ?? 0} / {join.total}경기</dd></div>}
                {turn && <div><dt>음료 봉사</dt><dd>{turn.year > year ? '내년 ' : ''}{turn.month}월</dd></div>}
              </dl>
            </>) : (
              <div className="inline-cta">
                <p className="muted">{me.login ? '이름을 고르면' : '로그인하면'} 팀 명단, 티어, 받은 피드백, 참가 기록이 보입니다.</p>
                <Button label={me.login ? '이름 선택' : '로그인'} onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} />
              </div>
            )}
          </Section>
          </div>
          <section className="stack-sm">
            <div className="panel-head"><h2>최근 경기</h2><a href={href('/matches/')}>전체 경기</a></div>
            {last ? <MatchItem m={last} year={year} note="" fresh={fresh[last.id]} /> : <p className="muted">아직 저장된 경기가 없습니다.</p>}
          </section>
        </div>
        {past.length > 0 && <div className="match-rail" role="group" aria-label="지난 경기">{past.slice(0, 6).map((m) => <MatchItem key={m.id} m={m} year={year} note="" fresh={fresh[m.id]} />)}</div>}
      </div>

      {(me.num != null || admin) && <ActivityPanel players={data.players} />}

      {!data.limited && <div className="home-pair">
        {join && (
          <Section title={`${join.year}년 참가`} aside={join.rows.length > 5 ? <button type="button" className="link" aria-haspopup="dialog" onClick={() => setJoinAll(true)}>전체 순위</button> : <span className="muted">{join.total}경기</span>}>
            <JoinRows rows={join.rows.slice(0, 5)} />
            <Sheet title={`${join.year}년 참가 순위`} isOpen={joinAll} onClose={() => setJoinAll(false)}>
              <p className="muted">{join.total}경기, {join.rows.length}명</p>
              <JoinRows rows={join.rows} />
            </Sheet>
          </Section>
        )}
        {(me.num != null || admin) && (
          <Section title="피드백 랭킹">
            {!top ? <p className="muted">불러오는 중입니다.</p> : top.length === 0 ? <p className="muted">받은 피드백에 좋아요를 누르면 쓴 사람의 점수가 1점 오릅니다.</p> : (
              <ol className="rows">
                {top.map((x) => (
                  <li key={x.num}><a className="row join-row" href={href(`/squad/${x.num}/`)}><span className="muted">{x.rank}</span><b>{x.name}</b><span className="row-end">{x.score}점</span></a></li>
                ))}
              </ol>
            )}
          </Section>
        )}
        <Section title="음료 봉사" aside={<a href={href('/guide/#duty')}>봉사표</a>}>
          <dl className="kv">
            {duty.map((d) => <div key={d.month}><dt>{d.month}월</dt><dd>{d.p1}, {d.p2}</dd></div>)}
          </dl>
        </Section>
        <Section title="티어 대결">
          <div className="inline-cta">
            <p className="muted">두 선수 중 더 잘하는 쪽을 고릅니다.</p>
            <Button label="대결 시작" href={href('/tier/?play=1')} />
          </div>
        </Section>
      </div>}
    </div>
  );
}

export default function HomeApp() {
  return <ThemeRoot><Home /></ThemeRoot>;
}
