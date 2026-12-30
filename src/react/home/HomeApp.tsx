// 홈(2026-12-30 모바일 개편). 폰에서 가장 자주 하는 일을 위에서부터: 최근 경기, 내 선수, 봉사. 티어 대결은 여러 기능 중 하나라 맨 아래 작은 칸에 둔다(2026-12-30 사용자).
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { fetchMyFeedback, fetchStatHistory } from '../../lib/api';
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
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { dutyMonths } from './model';

function Home() {
  const { data } = useData();
  const me = useMeInfo();
  const [hist, setHist] = useState<StatLogRow[] | null>(null);
  const [got, setGot] = useState<Record<number, number>>({});
  useEffect(() => {
    let live = true;
    setGot({});
    if (me.num != null) fetchMyFeedback().then((r) => { if (live) setGot(r); }).catch(() => {});
    return () => { live = false; };
  }, [me.num]);
  useEffect(() => {
    if (me.num == null) { setHist(null); return; }
    fetchStatHistory(me.num).then(setHist).catch(() => setHist([]));
  }, [me.num]);

  if (!data) return <Loading />;
  const gotIds = Object.keys(got);
  const mine = data.players.find((p) => p.num === me.num);
  const rank = mine ? tierRows(data.players, 'ovr').flatMap((r) => r.players).findIndex((p) => p.num === mine.num) + 1 : 0;
  const wk = mine && hist ? change(series(hist, mine, 'ovr'), Date.now(), 7) : 0;
  const last = data.matches[0];
  const duty = dutyMonths(data, new Date());

  return (
    <div className="stack">
      <Section title="최근 경기" aside={<a href={href('/matches/')}>전체 경기</a>}>
        {last ? (
          <div className="last-match">
            <b>{M.matchLabel(last.date, Number(seoulToday().slice(0, 4)))}</b>
            <span>{M.isExternal(last)
              ? `${last.opponent} 상대${M.resultOf(last) ? ` · ${last.scoreUs} : ${last.scoreThem} ${M.RESULT_KO[M.resultOf(last)!]}` : ''}`
              : `자체전 · ${last.lineup.reduce((n, t) => n + t.members.length, 0)}명`}</span>
            {M.isVideoUrl(last.video) && <Button label="영상" href={href(`/matches/scenes/?id=${last.id}`)} />}
          </div>
        ) : <p className="muted">아직 저장된 경기가 없습니다.</p>}
      </Section>

      <Section title="내 선수">
        {mine ? (<>
          <a className="row" href={href(`/squad/${mine.num}/`)}>
            <Face p={mine} size={44} />
            <b>{mine.name}</b>
            <span className="row-end">{ovr(mine) > 0
              ? `${tierByNum(data.players).get(mine.num) ?? ''} 티어 · ${rank}위${wk ? ` · 이번 주 ${wk > 0 ? '+' : '−'}${Math.abs(wk)}` : ''}`
              : '능력치 배치 전'}</span>
          </a>
          {gotIds.length > 0 && (
            <a className="row" href={href(gotIds.length === 1 ? `/matches/scenes/?id=${gotIds[0]}` : '/matches/?mine=1')}>
              <b>받은 피드백</b><span className="row-end">{gotIds.reduce((n, k) => n + got[Number(k)], 0)}개</span>
            </a>
          )}</>
        ) : (
          <div className="inline-cta">
            <p className="muted">로그인하고 이름을 고르면 내 순위가 여기에 보입니다.</p>
            <Button label={me.login ? '이름 선택' : '로그인'} onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} />
          </div>
        )}
      </Section>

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
    </div>
  );
}

export default function HomeApp() {
  return <ThemeRoot><Home /></ThemeRoot>;
}
