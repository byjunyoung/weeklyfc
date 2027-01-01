// 피드백 하나 = 스레드 하나. PC(inline)는 오른쪽 목록에서 고른 피드백 안에 펼쳐 두고, 폰은 요약 한 줄을 누르면 영상 아래를 덮으며 열린다.
// 답글에 또 답글을 달지 않고 시간순 한 줄기로 잇는다. 쓰던 글은 부모가 들고 있어 다른 피드백을 보고 와도 남는다.
import { Button } from '@astryxdesign/core/Button';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useAdminOver } from '../admin';
import { addReply, deleteReply } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { matchLabel } from '../../lib/matches';
import { REPLY_MAX, splitBody, type Reply, type Scene } from '../../lib/scenes';
import { Face, useConfirm, useNotify } from '../ui';
import TimeText from './TimeText';

const when = (r: Reply): string => {
  const today = seoulToday();
  return `${r.date === today ? '오늘' : matchLabel(r.date, Number(today.slice(0, 4)))} ${r.time}`;
};
const Who = ({ r, size }: { r: Reply; size: number }) => <Face p={{ pos: r.pos, jersey: r.jersey }} size={size} />;

/** 피드백 아래 버튼 하나. 댓글이 없으면 「댓글 등록」. */
export function ThreadLine({ scene, canReply, open, onOpen }: { scene: Scene; canReply: boolean; open: boolean; onOpen: () => void }) {
  const list = scene.replies;
  if (!list.length && !canReply) return null;
  const faces = [...new Map(list.map((r) => [r.by, r])).values()].slice(-3);
  return (
    <button type="button" className="chip th-line" aria-expanded={open} onClick={onOpen}>
      {faces.length > 0 && <span className="th-faces">{faces.map((r) => <Who key={r.id} r={r} size={28} />)}</span>}
      {list.length ? `댓글 ${list.length}개` : '댓글 등록'}
    </button>
  );
}

export default function Thread({ scene, canReply, draft, onDraft, reload, onTime, onClose, inline = false }: {
  inline?: boolean; scene: Scene; canReply: boolean; draft: string; onDraft: (v: string) => void; reload: () => Promise<void>; onTime?: (at: number) => void; onClose: () => void;
}) {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const { title, text } = splitBody(scene.body);

  // 폰은 자판이 올라오면 열리자마자 화면이 가려지니, 마우스를 쓰는 기기에서만 바로 입력칸으로.
  useEffect(() => { if (!inline) (matchMedia('(pointer: fine)').matches && input.current ? input.current : box.current)?.focus({ preventScroll: true }); }, []);
  // 자판이 올라온 만큼 줄여, 입력칸이 자판 위에 붙어 있게 한다.
  useEffect(() => {
    const v = window.visualViewport, root = document.documentElement;
    if (!v || inline) return;
    const fit = () => {
      root.style.setProperty('--vv-h', `${v.height}px`); root.style.setProperty('--vv-top', `${v.offsetTop}px`);
      root.classList.toggle('is-typing', v.scale === 1 && v.height < root.clientHeight * 0.75);
    };
    fit();
    v.addEventListener('resize', fit); v.addEventListener('scroll', fit);
    return () => { v.removeEventListener('resize', fit); v.removeEventListener('scroll', fit); root.style.removeProperty('--vv-h'); root.style.removeProperty('--vv-top'); root.classList.remove('is-typing'); };
  }, []);
  useLayoutEffect(() => { const t = input.current; if (!t) return; t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }, [draft, scene.id]);

  const save = async () => {
    if (busy || !draft.trim()) return;
    setBusy(true);
    try { await addReply(scene.id, draft); onDraft(''); await reload(); requestAnimationFrame(() => { if (inline) input.current?.scrollIntoView({ block: 'nearest' }); else list.current?.scrollTo({ top: list.current.scrollHeight }); }); }
    catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  const adminOver = useAdminOver();
  const del = async (r: Reply) => { try { await deleteReply(r.id); await reload(); } catch (e) { notify.error((e as Error).message); } };

  return (
    <aside className={inline ? 'th-in' : 'panel th'} aria-label="댓글" ref={box} tabIndex={-1} onKeyDown={(e) => { if (!inline && e.key === 'Escape' && !e.nativeEvent.isComposing && !e.defaultPrevented) onClose(); }}>
      {inline ? scene.replies.length > 0 && <h2>댓글 {scene.replies.length}개</h2> : <div className="panel-head th-head"><h2>댓글</h2><Button label="닫기" variant="ghost" onClick={onClose} /></div>}
      <div className="th-list" ref={list}>
        {!inline && <><div className="th-root">
          {text !== scene.body && <p><b><TimeText text={title} who={scene.who} onTime={onTime} /></b></p>}
          {text && <p className="sc-text"><TimeText text={text} who={scene.who} onTime={onTime} /></p>}
          {scene.by && <p className="muted">{scene.by}</p>}
        </div>
        <p className="th-count">{scene.replies.length ? `댓글 ${scene.replies.length}개` : '아직 댓글이 없습니다'}</p></>}
        <ul>
          {scene.replies.map((r) => (
            <li key={r.id}>
              <Who r={r} size={inline ? 24 : 36} />
              <div className="th-msg">
                <p><b>{r.by || '탈퇴한 선수'}</b> <span className="muted">{when(r)}</span></p>
                <p className="sc-text"><TimeText text={r.body} onTime={onTime} /></p>
              </div>
              {r.mine && <span className={adminOver(r.by) ? 'adm-more' : undefined}><MoreMenu label={`${r.by} 댓글 메뉴`} items={[{ label: '삭제', onClick: () => confirm({ title: '댓글을 삭제할까요?', description: '되돌릴 수 없습니다.', action: '삭제', danger: true, run: () => del(r) }) }]} /></span>}
            </li>
          ))}
        </ul>
      </div>
      {canReply && (
        <div className="th-form">
          <textarea ref={input} rows={1} aria-label="댓글" placeholder="댓글 추가" maxLength={REPLY_MAX} value={draft} onChange={(e) => onDraft(e.target.value)} />
          {draft.trim() && <Button label="등록" variant="primary" size="lg" isLoading={busy} onClick={save} />}
        </div>
      )}
      {confirmEl}
    </aside>
  );
}
