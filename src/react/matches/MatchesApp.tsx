// src/react/matches/MatchesApp.tsx — 지난 경기 목록. 계산은 lib/matches.ts(순수), 여기는 배선과 화면만.
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { useEffect, useState } from 'react';
import { deleteMatch, fetchMyMembership, fetchMyFeedback, fetchSceneCounts, setMatchScore } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import type { Match, Player } from '../../lib/types';
import { href } from '../../lib/url';
import TeamsShareModal from '../teams/TeamsShareModal';
import ThemeRoot from '../ThemeRoot';
import { Loading, Sheet, useConfirm, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';

const RESULT_BADGE = { W: 'success', D: 'neutral', L: 'error' } as const;

function MatchCard({ m, today, admin, scenes, canWrite, onTeamsImage }: { m: Match; today: string; admin: boolean; scenes: number; canWrite: boolean; onTeamsImage: (m: Match) => void }) {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const year = Number(today.slice(0, 4));

  // 상대팀 매치 스코어(2026-09-28) — 경기 뒤 관리자가 카드에서 넣는다.
  const ext = M.isExternal(m);
  const res = M.resultOf(m);
  const [scoring, setScoring] = useState(false);
  const [us, setUs] = useState<number | null>(m.scoreUs);
  const [them, setThem] = useState<number | null>(m.scoreThem);
  const [savingScore, setSavingScore] = useState(false);
  async function onSaveScore(): Promise<void> {
    if ((us == null) !== (them == null)) { notify.error('두 팀 점수를 모두 넣어 주세요'); return; }
    setSavingScore(true);
    try { await setMatchScore(m.id, us, them); setScoring(false); notify.ok('스코어 저장됨'); }
    catch (e) { notify.error((e as Error).message); }
    finally { setSavingScore(false); }
  }
  async function onDelete(): Promise<void> {
    try { await deleteMatch(m.id); notify.ok('지웠습니다'); } catch (e) { notify.error((e as Error).message); }
  }

  return (
    <section className="panel" aria-label={`${M.matchLabel(m.date, year)} 경기`}>
      <div className="panel-head">
        <h2>{M.matchLabel(m.date, year)}</h2>
        {res && <Badge variant={RESULT_BADGE[res]} label={M.RESULT_KO[res]} />}
      </div>
      {ext && <p className="score"><span>위클리</span><b>{res ? `${m.scoreUs} : ${m.scoreThem}` : '결과 입력 전'}</b><span>{m.opponent}</span></p>}
      <div className="teams">
        {m.lineup.map((t, i) => {
          const vest = M.vestOf(t.vest);
          return (
            <div key={`${t.vest}-${i}`} className="team">
              <p className="team-head">{!ext && <span className="vest" style={{ background: vest.color }} aria-hidden="true" />}<b>{ext ? '우리 팀' : vest.label}</b> <span className="muted">{t.members.length}명</span></p>
              <p className="team-names">{t.members.map((x) => (x.num == null ? `${x.name}(용병)` : x.name)).join(', ')}</p>
            </div>
          );
        })}
      </div>
      <div className="bar">
        {(M.isVideoUrl(m.video) || scenes > 0 || canWrite) && <Button label={scenes > 0 ? `영상·피드백 ${scenes}` : M.isVideoUrl(m.video) ? '영상' : '피드백 등록'} href={href(`/matches/scenes/?id=${m.id}`)} />}
        {!ext && <Button label="이미지 공유" onClick={() => onTeamsImage(m)} />}
        {admin && ext && <Button label={res ? '스코어 수정' : '스코어 입력'} onClick={() => setScoring(true)} />}
        {admin && <Button label={ext ? '명단 수정' : '팀 수정'} href={href(`/matches/new/?edit=${m.id}`)} />}
        {admin && <Button label="삭제" variant="ghost" onClick={() => confirm({ title: '이 경기를 지울까요?', description: `${M.matchLabel(m.date, year)} 팀 구성이 사라지고 되돌릴 수 없습니다.`, action: '삭제', danger: true, run: onDelete })} />}
      </div>
      {confirmEl}
      {admin && ext && (
        <Sheet title="스코어" isOpen={scoring} onClose={() => setScoring(false)} locked={savingScore}
          footer={<Button label="저장" variant="primary" size="lg" isLoading={savingScore} onClick={onSaveScore} />}>
          <div className="two">
            <NumberInput label="위클리" size="lg" min={0} max={99} isIntegerOnly value={us} onChange={(v) => setUs(v ?? null)} />
            <NumberInput label={m.opponent} size="lg" min={0} max={99} isIntegerOnly value={them} onChange={(v) => setThem(v ?? null)} />
          </div>
        </Sheet>
      )}
    </section>
  );
}

function Matches() {
  const { data } = useData();
  const admin = useAdmin();
  const [share, setShare] = useState<Match | null>(null);
  // 장면 개수와 내 올리기 허락. 못 읽으면 버튼만 안 보인다.
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [canWrite, setCanWrite] = useState(false);
  const me = useMeInfo();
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
  useEffect(() => {
    let live = true;
    setCanWrite(false);
    if (me.login) fetchMyMembership().then((r) => { if (live) setCanWrite(r.canWrite); }).catch(() => {});
    return () => { live = false; };
  }, [me.login, me.num]);
  if (!data) return <Loading />;
  const matches = data.matches ?? [];
  const players: Player[] = data.players;
  const today = seoulToday();
  const rec = M.record(matches);
  if (mine) {
    if (!got) return <Loading />;
    const list = matches.filter((m) => got[m.id]);
    return (
      <div className="stack">
        <div className="panel-head"><h2>받은 피드백</h2><a href={href('/matches/')}>전체 경기</a></div>
        {list.length === 0 && <EmptyState title="받은 피드백이 없습니다" description={me.num == null ? '로그인하고 이름을 고르면 보입니다.' : '나를 지정한 피드백이 등록되면 보입니다.'} />}
        {list.length > 0 && <div className="rows panel">
          {list.map((m) => <a key={m.id} className="row" href={href(`/matches/scenes/?id=${m.id}`)}><b>{M.matchLabel(m.date, Number(today.slice(0, 4)))}{m.opponent ? ` ${m.opponent}전` : ''}</b><span className="row-end">{got[m.id]}개</span></a>)}
        </div>}
      </div>
    );
  }
  return (
    <div className="stack">
      {admin && <div className="bar"><Button label="경기 등록" variant="primary" size="lg" href={href('/matches/new/')} /></div>}
      {rec.played > 0 && <p>상대팀 전적 <b>{rec.w}승 {rec.d}무 {rec.l}패</b> <span className="muted">득점 {rec.gf}, 실점 {rec.ga}</span></p>}
      {matches.length === 0 && <EmptyState title="아직 저장된 경기가 없습니다" description="관리자가 팀 짜기에서 저장하면 여기에 쌓입니다." />}
      {matches.map((m) => <MatchCard key={m.id} m={m} today={today} admin={admin} scenes={counts[m.id] ?? 0} canWrite={canWrite} onTeamsImage={setShare} />)}
      <TeamsShareModal open={!!share} onClose={() => setShare(null)} lineup={share?.lineup ?? []} players={players} date={share?.date ?? today} />
    </div>
  );
}

export default function MatchesApp() {
  return <ThemeRoot><Matches /></ThemeRoot>;
}
