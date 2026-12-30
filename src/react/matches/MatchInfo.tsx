// 경기 화면의 참가 선수와 관리(2026-12-30). 목록은 영상만 보이게 하고 여기로 옮겼다.
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { useEffect, useState } from 'react';
import { deleteMatch, setMatchScore, setMatchVideo } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import * as M from '../../lib/matches';
import type { Data, Match } from '../../lib/types';
import { href } from '../../lib/url';
import { videoText } from '../../lib/kakao';
import CopySheet from '../kakao/CopySheet';
import NoticeSheet from '../kakao/NoticeSheet';
import SettleSheet from '../kakao/SettleSheet';
import TeamsShareModal from '../teams/TeamsShareModal';
import { Sheet, useConfirm, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';

/** 경기 화면 아래쪽의 팀 명단과 관리 버튼. 스코어는 경기 뒤 관리자가 여기서 넣는다. */
export default function MatchInfo({ m, data }: { m: Match; data: Data }) {
  const admin = useAdmin();
  const today = seoulToday();
  const [share, setShare] = useState(false);
  // 단톡방에 올릴 글: 전날 공지, 경기 뒤 정산과 영상
  const [talk, setTalk] = useState<'notice' | 'settle' | 'video' | null>(null);
  const ahead = m.date >= today;
  useEffect(() => { if (admin && new URLSearchParams(location.search).get('notice') === '1') { setTalk('notice'); const u = new URL(location.href); u.searchParams.delete('notice'); history.replaceState(null, '', u); } }, [admin]);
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
  return (
    <section className="panel" aria-label={`${M.matchLabel(m.date, year)} 경기`}>
      <div className="panel-head">
        <h2>참가 선수</h2>
      </div>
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
        {admin && ahead && <Button label="경기 공지" variant="primary" onClick={() => setTalk('notice')} />}
        {m.date <= today && m.lineup.length > 0 && <Button label="정산" onClick={() => setTalk('settle')} />}
        {M.isVideoUrl(m.video) && <Button label="영상 공유" onClick={() => setTalk('video')} />}
        {!ext && m.lineup.length > 0 && <Button label="이미지 공유" onClick={() => setShare(true)} />}
        {admin && ext && <Button label={res ? '스코어 수정' : '스코어 입력'} onClick={() => setScoring(true)} />}
        {admin && !ahead && <Button label={m.video ? '영상 주소 수정' : '영상 주소 입력'} onClick={() => { setUrl(m.video); setLinking(true); }} />}
        {admin && <Button label={ext ? '명단 수정' : '팀 수정'} href={href(`/matches/new/?edit=${m.id}`)} />}
        {admin && <Button label="삭제" variant="ghost" onClick={() => confirm({ title: '이 경기를 지울까요?', description: `${M.matchLabel(m.date, year)} 팀 구성이 사라지고 되돌릴 수 없습니다.`, action: '삭제', danger: true, run: onDelete })} />}
      </div>
      {confirmEl}
      {admin && <NoticeSheet open={talk === 'notice'} onClose={() => setTalk(null)} m={m} data={data} />}
      {m.lineup.length > 0 && <SettleSheet open={talk === 'settle'} onClose={() => setTalk(null)} m={m} />}
      <CopySheet title="영상 공유" open={talk === 'video'} onClose={() => setTalk(null)} text={talk === 'video' ? videoText(m, location.origin + href(`/matches/scenes/?id=${m.id}`)) : ''} />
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
