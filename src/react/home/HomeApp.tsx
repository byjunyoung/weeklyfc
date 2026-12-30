// 홈(2026-12-30 모바일 개편). 폰에서 가장 자주 하는 일을 위에서부터: 대결, 최근 경기, 내 선수, 봉사.
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { fetchStatHistory, fetchTodayStats, type TodayStats } from '../../lib/api';
import { tierByNum } from '../../lib/card';
import { change, series } from '../../lib/history';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import { ovr } from '../../lib/stats';
import { tierRows } from '../../lib/tier';
import type { StatLogRow } from '../../lib/types';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { dutyMonths } from './model';

function Home() {
  const { data } = useData();
  const admin = useAdmin();
  const me = useMeInfo();
  const [today, setToday] = useState<TodayStats | null>(null);
  useEffect(() => { fetchTodayStats().then(setToday).catch(() => {}); }, []);
  const [hist, setHist] = useState<StatLogRow[] | null>(null);
  useEffect(() => {
    if (me.num == null) { setHist(null); return; }
    fetchStatHistory(me.num).then(setHist).catch(() => setHist([]));
  }, [me.num]);

  if (!data) return <Loading />;
  const mine = data.players.find((p) => p.num === me.num);
  const rank = mine ? tierRows(data.players, 'ovr').flatMap((r) => r.players).findIndex((p) => p.num === mine.num) + 1 : 0;
  const wk = mine && hist ? change(series(hist, mine, 'ovr'), Date.now(), 7) : 0;
  const last = data.matches[0];
  const duty = dutyMonths(data, new Date());

  return (
    <div className="stack">
      <section className="panel hero">
        <h2>누가 더 잘할까요?</h2>
        <p className="muted">둘 중 한 명을 고르면 티어가 바로 바뀝니다.{today ? ` 오늘 ${today.duels}판 진행됐습니다.` : ''}</p>
        <Button label="티어 대결 시작" variant="primary" size="lg" width="100%" href={href('/tier/?play=1')} />
      </section>

      {admin && (
        <div className="bar">
          <Button label="경기 등록" size="lg" href={href('/matches/new/')} />
          <Button label="선수 관리" size="lg" href={href('/squad/')} />
          <Button label="통계" size="lg" href={href('/stats/')} />
        </div>
      )}

      <Section title="최근 경기" aside={<a href={href('/matches/')}>전체 보기</a>}>
        {last ? (
          <div className="last-match">
            <b>{M.matchLabel(last.date, Number(seoulToday().slice(0, 4)))}</b>
            <span>{M.isExternal(last)
              ? `${last.opponent} 상대${M.resultOf(last) ? ` · ${last.scoreUs} : ${last.scoreThem} ${M.RESULT_KO[M.resultOf(last)!]}` : ''}`
              : `자체전 · ${last.lineup.reduce((n, t) => n + t.members.length, 0)}명`}</span>
            {M.isVideoUrl(last.video) && <Button label="영상 보기" href={last.video} target="_blank" rel="noopener" />}
          </div>
        ) : <p className="muted">아직 저장된 경기가 없습니다.</p>}
      </Section>

      <Section title="내 선수">
        {mine ? (
          <a className="row" href={href(`/squad/${mine.num}/`)}>
            <Face p={mine} size={44} />
            <b>{mine.name}</b>
            <span className="row-end">{ovr(mine) > 0
              ? `${tierByNum(data.players).get(mine.num) ?? ''} 티어 · ${rank}위${wk ? ` · 이번 주 ${wk > 0 ? '+' : '−'}${Math.abs(wk)}` : ''}`
              : '능력치 배치 전'}</span>
          </a>
        ) : (
          <div className="inline-cta">
            <p className="muted">로그인하고 이름을 고르면 내 순위가 여기에 보입니다.</p>
            <Button label={me.login ? '이름 고르기' : '로그인'} onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} />
          </div>
        )}
      </Section>

      <Section title="음료 봉사" aside={<a href={href('/guide/#duty')}>봉사표</a>}>
        <dl className="kv">
          {duty.map((d) => <div key={d.month}><dt>{d.month}월</dt><dd>{d.p1}, {d.p2}</dd></div>)}
        </dl>
      </Section>
    </div>
  );
}

export default function HomeApp() {
  return <ThemeRoot><Home /></ThemeRoot>;
}
