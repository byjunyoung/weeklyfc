// 메모 붙여 넣기 — 넣는 대로 아래에 장면으로 나뉘어 보이고, 그대로 올린다. 글은 고치지 않는다.
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useMemo, useState } from 'react';
import { addScenes } from '../../lib/api';
import { formatTime, parseMemo, splitBody } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { Sheet, useNotify } from '../ui';
import WhoPick from './WhoPick';

export default function AddSheet({ open, match, onClose, onSaved }: { open: boolean; match: Match; onClose: () => void; onSaved: () => Promise<void> }) {
  const notify = useNotify();
  const [memo, setMemo] = useState('');
  const [who, setWho] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => parseMemo(memo), [memo]);
  const noTime = rows.filter((r) => r.start == null).length;
  const save = async () => {
    setBusy(true);
    try { await addScenes(match.id, rows, who); setMemo(''); setWho([]); onClose(); notify.ok(`피드백 ${rows.length}개를 등록했습니다`); await onSaved(); }
    catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet title="피드백 등록" isOpen={open} onClose={onClose} locked={busy}
      footer={<Button label={who.length ? `${who.length}명에게 등록` : '전체 공개로 등록'} variant="primary" size="lg" isDisabled={!rows.length} isLoading={busy} onClick={save} />}>
      <TextArea label="메모" description="시간으로 시작하는 줄마다 피드백이 하나씩 등록됩니다." rows={7} value={memo} onChange={setMemo} isDisabled={busy}
        placeholder={'03:12 왼쪽 돌파\n수비가 안쪽으로 몰려 바깥이 비었다\n15:40-16:05 뒷공간 놓침'} />
      <WhoPick match={match} value={who} onChange={setWho} disabled={busy} />
      {rows.length > 0 && (
        <div className="stack-sm">
          <h3>등록할 피드백 {rows.length}개</h3>
          {noTime > 0 && <p className="err">시간을 못 읽은 줄이 {noTime}개 있습니다. 필요 없으면 메모에서 지우고, 필요하면 등록한 뒤 시간을 넣어 주세요.</p>}
          <ol className="rows">
            {rows.map((r, i) => {
              const { title, text } = splitBody(r.body);
              return (
                <li key={i} className="row sc-row">
                  <span className="sc-time">{r.start == null ? '시간 없음' : <>{formatTime(r.start)}{r.end != null && <><br />-{formatTime(r.end)}</>}</>}</span>
                  <span className="sc-title">{title}{text && <span className="muted sc-text"><br />{text}</span>}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Sheet>
  );
}
