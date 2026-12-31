// 고른 피드백의 댓글과 답글(한 단계). 쓰던 글은 부모가 들고 있어 다른 피드백을 보고 와도 남는다.
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useRef, useState } from 'react';
import { addReply, deleteReply } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { matchLabel } from '../../lib/matches';
import { REPLY_MAX, replyCount, threads, type Reply, type Scene } from '../../lib/scenes';
import { useConfirm, useNotify } from '../ui';
import TimeText from './TimeText';

export type ReplyDraft = { body: string; to: number | null };

export default function Replies({ scene, canReply, draft, onDraft, reload, onTime }: { scene: Scene; canReply: boolean; draft: ReplyDraft; onDraft: (d: ReplyDraft) => void; reload: () => Promise<void>; onTime?: (at: number) => void }) {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const form = useRef<HTMLDivElement>(null);
  const n = replyCount(scene.replies);
  const to = scene.replies.find((r) => r.id === draft.to && !r.gone) ?? null;
  const year = Number(seoulToday().slice(0, 4));
  if (!canReply && !n) return null;

  const onReply = (r: Reply) => { onDraft({ ...draft, to: r.id }); form.current?.querySelector('textarea')?.focus(); };
  const save = async () => {
    if (busy || !draft.body.trim()) return;
    setBusy(true);
    try { await addReply(scene.id, draft.body, to?.id ?? null); onDraft({ body: '', to: null }); await reload(); }
    catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  const del = async (r: Reply) => { try { await deleteReply(r.id); await reload(); } catch (e) { notify.error((e as Error).message); } };
  const item = (r: Reply, top: boolean) => r.gone ? <p className="muted">삭제된 댓글입니다</p> : (
    <>
      <p className="rp-by"><b>{r.by || '탈퇴한 선수'}</b> <span className="muted">{matchLabel(r.date, year)}</span></p>
      <p className="sc-text"><TimeText text={r.body} onTime={onTime} /></p>
      {((top && canReply) || r.mine) && <div className="rp-act">
        {top && canReply && <Button label="답글" variant="ghost" onClick={() => onReply(r)} />}
        {r.mine && <Button label="삭제" variant="ghost" onClick={() => confirm({ title: top ? '댓글을 삭제할까요?' : '답글을 삭제할까요?', description: '되돌릴 수 없습니다.', action: '삭제', danger: true, run: () => del(r) })} />}
      </div>}
    </>
  );
  return (
    <div className="rp">
      <h3>댓글{n > 0 && ` ${n}`}</h3>
      {scene.replies.length > 0 && <ul>
        {threads(scene.replies).map(({ top, under }) => (
          <li key={top.id}>
            {item(top, true)}
            {under.length > 0 && <ul>{under.map((r) => <li key={r.id}>{item(r, false)}</li>)}</ul>}
          </li>
        ))}
      </ul>}
      {canReply && (
        <div className="rp-form" ref={form}>
          <TextArea label={to ? `${to.by}에게 답글` : '댓글 등록'} rows={2} htmlMaxLength={REPLY_MAX} value={draft.body} onChange={(body) => onDraft({ ...draft, body })} />
          <div className="bar">
            <Button label="등록" variant="primary" isLoading={busy} isDisabled={!draft.body.trim()} onClick={save} />
            {to && <Button label="답글 취소" variant="ghost" isDisabled={busy} onClick={() => onDraft({ ...draft, to: null })} />}
          </div>
        </div>
      )}
      {confirmEl}
    </div>
  );
}
