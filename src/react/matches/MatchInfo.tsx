// 경기 화면의 참가 선수와 관리(2026-12-30). 목록은 영상만 보이게 하고 여기로 옮겼다.
import { Button } from '@astryxdesign/core/Button';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { TextInput } from '@astryxdesign/core/TextInput';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { useEffect, useState } from 'react';
import { AdmIcon } from '../admin';
import { deleteMatch, setMatchScore, setMatchVideo } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import type { Data, Match } from '../../lib/types';
import { href } from '../../lib/url';
import { MESSAGES } from '../kakao/messages';
import TeamsShareModal from '../teams/TeamsShareModal';
import { Sheet, useConfirm, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';

/** 경기 화면 아래쪽의 팀 명단과 관리 버튼. 유튜브 영상 설명처럼 접어 두고 누르면 펼친다(2026-12-31). 스코어는 경기 뒤 관리자가 여기서 넣는다. bare = 명단을 따로 그리는 화면(BeforeMatch)에서 버튼만. */
export default function MatchInfo({ m, data, bare = false }: { m: Match; data: Data; bare?: boolean }) {
  const admin = useAdmin();
  const today = seoulToday();
  const [share, setShare] = useState(false);
  const [open, setOpen] = useState(m.date >= today);   // 아직 안 치른 경기는 팀부터 보러 온다
  // 단톡방에 올릴 글(kakao/messages.tsx). ?talk=이름 으로 오면 그 창부터 연다
  const [talk, setTalk] = useState<string | null>(null);
  const says = MESSAGES.filter((x) => x.show({ m, admin, today }));
  useEffect(() => {
    const u = new URL(location.href), want = u.searchParams.get('talk');
    if (!want || !says.some((x) => x.key === want)) return;   // 관리자인지 읽기 전이면 읽은 뒤 다시 본다
    setTalk(want); u.searchParams.delete('talk'); history.replaceState(null, '', u);
  }, [admin]);   // eslint-disable-line react-hooks/exhaustive-deps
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
  // 업로드 스킬을 거치지 않은 경기는 여기서 영상 주소를 붙인다
  const [linking, setLinking] = useState(false);
  const [url, setUrl] = useState(m.video);
  async function onSaveVideo(): Promise<void> {
    if (url.trim() && !M.isVideoUrl(url.trim())) { notify.error('유튜브 주소를 확인해 주세요'); return; }
    setSavingScore(true);
    try { await setMatchVideo(m.id, url.trim()); setLinking(false); notify.ok('영상 주소 저장됨'); }
    catch (e) { notify.error((e as Error).message); }
    finally { setSavingScore(false); }
  }
  async function onDelete(): Promise<void> {
    try { await deleteMatch(m.id); location.href = href('/matches/'); } catch (e) { notify.error((e as Error).message); }
  }

  if (!admin && m.lineup.length === 0) return null;
  const edits = admin ? [
    ...(ext ? [{ label: res ? '스코어 수정' : '스코어 입력', onClick: () => setScoring(true) }] : []),
    ...(m.date < today ? [{ label: m.video ? '영상 주소 수정' : '영상 주소 입력', onClick: () => { setUrl(m.video); setLinking(true); } }] : []),
    { label: ext ? '명단 수정' : '팀 수정', onClick: () => { location.href = href(`/matches/new/?edit=${m.id}`); } },
    { label: '삭제', onClick: () => confirm({ title: '이 경기를 지울까요?', description: `${M.matchLabel(m.date, year)} 팀 구성이 사라지고 되돌릴 수 없습니다.`, action: '삭제', danger: true, run: onDelete }) },
  ] : [];
  const canShare = !ext && m.lineup.length > 0;
  const nameOf = (x: Match['lineup'][number]['members'][number]) => (x.num == null ? M.guestLabel(x.name) : x.name);
  return (
    <section className="mi" aria-label={`${M.matchLabel(m.date, year)} 경기`}>
      {!bare && m.lineup.length > 0 && (
        <div className="mi-box">
          <button type="button" className="mi-head" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="mi-line"><b>참가 선수 {M.peopleOf(m)}명</b>{M.planText(m) && <span className="muted">{M.planText(m)}</span>}<b className="mi-more">{open ? '간략히' : '더보기'}</b></span>
            {!open && <span className="mi-names muted">{m.lineup.flatMap((t) => t.members.map(nameOf)).join(', ')}</span>}
          </button>
          {open && (
            <div className="teams">
              {m.lineup.map((t, i) => {
                const vest = M.vestOf(t.vest);
                return (
                  <div key={`${t.vest}-${i}`} className="mi-team">
                    {!ext && <p className="team-head"><span className="vest" style={{ background: vest.color }} aria-hidden="true" /><b>{vest.label}</b> <span className="muted">{t.members.length}명</span></p>}
                    <p className="team-names">{t.members.map(nameOf).join(', ')}</p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
      {/* 경기 뒤 한두 번 쓰는 일이라 맨 아래에 둔다. 위에는 늘 보는 참가 선수. */}
      {(says.length > 0 || canShare || edits.length > 0) && (
        <div className="mi-acts">
          {says.map((x) => <button key={x.key} type="button" className={x.admin ? 'pill adm' : 'pill'} onClick={() => setTalk(x.key)}>{x.admin && <AdmIcon />}{x.label}</button>)}
          {canShare && <button type="button" className="pill" onClick={() => setShare(true)}>이미지 공유</button>}
          {edits.length > 0 && <span className="adm-more"><MoreMenu label="경기 관리" items={edits} /></span>}
        </div>
      )}
      {confirmEl}
      {says.map(({ key, Sheet: S }) => <S key={key} open={talk === key} onClose={() => setTalk(null)} m={m} data={data} />)}
      <TeamsShareModal open={share} onClose={() => setShare(false)} lineup={m.lineup} players={data.players} date={m.date} />
      {admin && (
        <Sheet title="영상 주소" isOpen={linking} onClose={() => setLinking(false)} locked={savingScore}
          footer={<Button label="저장" variant="primary" size="lg" isLoading={savingScore} onClick={onSaveVideo} />}>
          <TextInput label="유튜브 주소" type="url" size="lg" placeholder="https://youtu.be/" value={url} onChange={setUrl} />
        </Sheet>
      )}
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
