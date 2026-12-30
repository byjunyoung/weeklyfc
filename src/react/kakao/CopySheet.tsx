// 단톡방에 붙일 글을 보여 주고 복사한다. 글은 그 자리에서 고칠 수 있다.
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useEffect, useState, type ReactNode } from 'react';
import { Sheet, useNotify } from '../ui';

/** 카톡 인앱처럼 클립보드가 막힌 곳에서는 옛 방식으로 한 번 더 해 본다. */
export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래로 */ }
  const el = document.createElement('textarea');
  el.value = text; el.style.cssText = 'position:fixed;opacity:0;font-size:16px';
  (document.querySelector('dialog[open]') ?? document.body).append(el);
  el.select(); el.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  el.remove();
  return ok;
}

export default function CopySheet({ title, open, onClose, text, children, onCopied }: { title: string; open: boolean; onClose: () => void; text: string; children?: ReactNode; onCopied?: () => void }) {
  const notify = useNotify();
  const [v, setV] = useState(text);
  const [canShare, setCanShare] = useState(false);
  useEffect(() => { setV(text); }, [text, open]);   // 위 칸을 바꾸면 글도 새로 쓴다
  // 카톡 안에서 연 화면은 공유 창이 제대로 안 떠서 복사만 둔다
  useEffect(() => { setCanShare(typeof navigator.share === 'function' && navigator.maxTouchPoints > 0 && !/KAKAOTALK/i.test(navigator.userAgent)); }, []);
  const copy = async () => {
    if (await copyText(v)) { onCopied?.(); notify.ok('복사했습니다. 단톡방에 붙여 넣으세요'); onClose(); }
    else notify.error('복사하지 못했습니다. 글을 길게 눌러 복사해 주세요');
  };
  const share = async () => {
    try { await navigator.share({ text: v }); onCopied?.(); } catch (e) { if ((e as Error).name !== 'AbortError') notify.error('공유 창을 열지 못했습니다. 복사를 눌러 주세요'); }
  };
  return (
    <Sheet title={title} isOpen={open} onClose={onClose} footer={<>
      {canShare && <Button label="공유" size="lg" onClick={share} />}
      <Button label="복사" variant="primary" size="lg" isDisabled={!v.trim()} onClick={copy} />
    </>}>
      {children}
      <TextArea label="단톡방에 올릴 글" rows={Math.min(16, Math.max(6, v.split('\n').length + 1))} value={v} onChange={setV} />
    </Sheet>
  );
}
