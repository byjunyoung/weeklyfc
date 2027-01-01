// 공지. 관리자가 쓰고 팀원만 읽는다. 글은 서버가 팀원에게만 보낸다. ?id= 로 들어오면 그 글을 바로 연다.
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useCallback, useEffect, useState } from 'react';
import { deletePost, fetchPosts, readPost, savePost, type Post } from '../../lib/api';
import { linkParts, postParts, seoulToday } from '../../lib/html';
import { matchLabel } from '../../lib/matches';
import { href } from '../../lib/url';
import { AdminButton } from '../admin';
import CopySheet from '../kakao/CopySheet';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Loading, Sheet, useConfirm, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useMeInfo } from '../useMe';

/** 쓰기와 고치기. post 가 null 이면 새 글. */
function Editor({ post, open, onClose, onSaved }: { post: Post | null; open: boolean; onClose: () => void; onSaved: (id: number) => Promise<void> }) {
  const notify = useNotify();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setTitle(post?.title ?? ''); setBody(post?.body ?? ''); } }, [open, post]);
  const save = async () => {
    if (busy) return;
    setBusy(true);
    try { await onSaved(await savePost(post?.id ?? null, title, body)); }
    catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet title={post ? '공지 수정' : '공지 작성'} isOpen={open} onClose={onClose} locked={busy}
      footer={<Button label={post ? '저장' : '등록'} variant="primary" size="lg" isLoading={busy} isDisabled={!title.trim() || !body.trim()} onClick={save} />}>
      <TextInput label="제목" size="lg" value={title} onChange={(v) => setTitle(v.slice(0, 60))} />
      <TextArea label="내용" rows={8} maxLength={3000} value={body} onChange={setBody} description={post ? undefined : '등록하면 팀원의 상단 알림에 뜹니다.'} />
    </Sheet>
  );
}

function Posts() {
  const me = useMeInfo();
  const admin = useAdmin();
  const notify = useNotify();
  const [confirm, confirmBox] = useConfirm();
  const [list, setList] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [mode, setMode] = useState<'read' | 'edit' | 'copy' | null>(null);
  const member = me.num != null || !!me.admin;

  const load = useCallback(async () => { setList(await fetchPosts()); }, []);
  const open = useCallback((id: number) => {
    setNow(id); setMode('read');
    readPost(id).then(() => setList((l) => l && l.map((p) => (p.id === id ? { ...p, fresh: false } : p)))).catch(() => {});
  }, []);
  useEffect(() => {
    let live = true;
    setList(null); setFailed(false); setMode(null);
    if (!member) return;
    fetchPosts().then((r) => {
      if (!live) return;
      setList(r);
      const id = Number(new URLSearchParams(location.search).get('id'));
      if (r.some((p) => p.id === id)) open(id);
    }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; };
  }, [member, me.num, open]);

  if (!member) return <MemberOnly />;
  if (failed) return <EmptyState title="공지를 불러오지 못했습니다" actions={<Button label="다시 시도" size="lg" onClick={() => location.reload()} />} />;
  if (!list) return <Loading />;
  const year = Number(seoulToday().slice(0, 4));
  const post = list.find((p) => p.id === now) ?? null;
  const onDelete = () => post && confirm({ title: '공지를 삭제할까요?', description: `「${post.title}」을 삭제합니다. 되돌릴 수 없습니다.`, action: '삭제', danger: true, run: async () => {
    try { await deletePost(post.id); setMode(null); await load(); notify.ok('삭제했습니다'); } catch (e) { notify.error((e as Error).message); }
  } });
  return (
    <div className="stack">
      {admin && <div className="bar"><AdminButton label="공지 작성" size="lg" onClick={() => { setNow(null); setMode('edit'); }} /></div>}
      {list.length === 0 ? <EmptyState title="등록된 공지가 없습니다" /> : (
        <ul className="rows panel">
          {list.map((p) => (
            <li key={p.id}><button type="button" className="row post-row" aria-haspopup="dialog" onClick={() => open(p.id)}>
              <span className="notice-title">{p.title}</span>
              <span className="row-end sc-meta">{p.fresh && <><Badge variant="info" label="NEW" /> </>}{matchLabel(p.date, year)}</span>
            </button></li>
          ))}
        </ul>
      )}
      <Sheet title={post?.title ?? '공지'} isOpen={mode === 'read' && !!post} onClose={() => setMode(null)} footer={admin && <>
        <AdminButton label="수정" size="lg" onClick={() => setMode('edit')} />
        <AdminButton label="삭제" size="lg" onClick={onDelete} />
        <AdminButton label="단톡방 글" size="lg" onClick={() => setMode('copy')} />
      </>}>
        {post && <>
          <p className="muted">{matchLabel(post.date, year)}{post.edited && ' · 수정됨'}</p>
          {postParts(post.body).map((part, n) => ('images' in part
            ? <div key={n} className="post-images" role="group" aria-label={`이미지 ${part.images.length}장`} tabIndex={0}>{part.images.map((src, i) => <img key={src} src={src} alt={`${post.title} ${i + 1}`} decoding="async" />)}</div>
            : <p key={n} className="post-body">{linkParts(part.text).map((x, i) => (x.url ? <a key={i} href={x.url} target="_blank" rel="noopener noreferrer">{x.text}</a> : x.text))}</p>))}
        </>}
      </Sheet>
      {admin && <Editor post={post} open={mode === 'edit'} onClose={() => setMode(post ? 'read' : null)} onSaved={async (id) => { await load(); setNow(id); setMode('read'); notify.ok(post ? '저장했습니다' : '등록했습니다'); }} />}
      {admin && post && <CopySheet title="단톡방 글" open={mode === 'copy'} onClose={() => setMode('read')} text={`[공지] ${post.title}\n\n${postParts(post.body).flatMap((x) => ('text' in x ? [x.text] : [])).join('\n\n')}\n\n${location.origin}${href(`/posts/?id=${post.id}`)}`} />}
      {confirmBox}
    </div>
  );
}

export default function PostsApp() {
  return <ThemeRoot><Posts /></ThemeRoot>;
}
