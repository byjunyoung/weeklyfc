// 장면 하나 고치기·지우기. 올린 사람과 관리자만 연다(서버도 다시 확인한다).
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { deleteScene, updateScene } from '../../lib/api';
import { BODY_MAX, formatTime, overLength, parseTime, type Scene, type Scope } from '../../lib/scenes';
import type { Match, Player } from '../../lib/types';
import { useAdminOver } from '../admin';
import { Sheet, useConfirm, useNotify } from '../ui';
import { useData } from '../useData';
import TagArea from './TagArea';
import { TAG_HELP, useTagged } from './useTagged';
import ScopePick from './ScopePick';

const NONE: Player[] = [];

export default function SceneSheet({ scene, match, length, onClose, onSaved }: { scene: Scene | null; match: Match; length: () => number; onClose: () => void; onSaved: () => Promise<void> }) {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [body, setBody] = useState('');
  const [who, setWho] = useState<number[]>([]);
  const [scope, setScope] = useState<Scope>('all');
  const adminOver = useAdminOver();
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const players = useData().data?.players ?? NONE;
  const tagged = useTagged(body, setBody, who, setWho, players);
  useEffect(() => {
    if (!scene) return;
    setStart(scene.start == null ? '' : formatTime(scene.start)); setEnd(scene.end == null ? '' : formatTime(scene.end)); setBody(scene.body); setWho(scene.who.map((w) => w.num)); setScope(scene.scope); setErr('');
  }, [scene]);
  const save = async () => {
    if (!scene) return;
    const s = parseTime(start), e = parseTime(end);
    if (start.trim() && s == null) { setErr('시작 시간을 15:40처럼 적어 주세요'); return; }
    if (end.trim() && (e == null || s == null || e <= s)) { setErr('끝 시간은 시작보다 뒤여야 합니다'); return; }
    const long = overLength(s, length()) || overLength(e, length());
    if (long) { setErr(long); return; }
    if (!body.trim()) { setErr('설명을 넣어 주세요'); return; }
    if (scope === 'only' && !tagged.value.length) { setErr('볼 선수를 한 명 이상 태그해 주세요'); return; }
    setErr(''); setBusy(true);
    try { await updateScene({ ...scene, start: s, end: e, body }, scope === 'me' ? [] : tagged.value, scope); onClose(); notify.ok('저장했습니다'); await onSaved(); }
    catch (x) { notify.error((x as Error).message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!scene) return;
    try { await deleteScene(scene.id); onClose(); notify.ok('지웠습니다'); await onSaved(); } catch (x) { notify.error((x as Error).message); }
  };
  return (
    <>
      <Sheet title="피드백 수정" isOpen={!!scene} onClose={onClose} locked={busy} footer={<>
        <Button label="삭제" variant="ghost" size="lg" isDisabled={busy} onClick={() => confirm({ title: '피드백을 삭제할까요?', description: '되돌릴 수 없습니다.', action: '삭제', danger: true, run: del })} />
        <Button label="저장" variant="primary" size="lg" isLoading={busy} onClick={save} />
      </>}>
        <div className="two">
          <TextInput label="시작" size="lg" placeholder="15:40" value={start} onChange={setStart} />
          <TextInput label="끝" size="lg" placeholder="비우면 15초" value={end} onChange={setEnd} />
        </div>
        <TagArea match={match} players={players} label="설명" description={`첫 줄이 제목이 됩니다. ${TAG_HELP}`} rows={6} htmlMaxLength={BODY_MAX} value={body} onChange={setBody} />
        <ScopePick match={match} scope={scope} onScope={(v) => { setScope(v); setErr(''); }} picked={who.length > 0} canHide={!!scene && !adminOver(scene.by)} value={tagged.value} onChange={tagged.set} disabled={busy} />
        {err && <p className="err" role="alert">{err}</p>}
      </Sheet>
      {confirmEl}
    </>
  );
}
