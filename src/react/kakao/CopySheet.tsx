// 단톡방에 올릴 글을 보여 주고 내보낸다. 글은 그 자리에서 고칠 수 있다. 내보내는 통로는 channels.ts 에 있다.
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useEffect, useState, type ReactNode } from 'react';
import { Sheet, useNotify } from '../ui';
import { CHANNELS, type Channel } from './channels';

export default function CopySheet({ title, open, onClose, text, label = '단톡방에 올릴 글', children, onSent }: { label?: string; title: string; open: boolean; onClose: () => void; text: string; children?: ReactNode; onSent?: () => void }) {
  const notify = useNotify();
  const [v, setV] = useState(text);
  const [ways, setWays] = useState<Channel[]>([]);
  useEffect(() => { setV(text); }, [text, open]);   // 위 칸을 바꾸면 글도 새로 쓴다
  useEffect(() => { setWays(CHANNELS.filter((c) => c.ready())); }, []);
  const send = async (c: Channel) => {
    try {
      const done = await c.send(v);
      if (done) { onSent?.(); notify.ok(done); onClose(); }
    } catch (e) { notify.error((e as Error).message); }
  };
  return (
    <Sheet title={title} isOpen={open} onClose={onClose} footer={<>
      {ways.map((c) => <Button key={c.key} label={c.label} variant={c.primary ? 'primary' : 'secondary'} size="lg" isDisabled={!v.trim()} onClick={() => send(c)} />)}
    </>}>
      {children}
      <TextArea label={label} rows={Math.min(16, Math.max(6, v.split('\n').length + 1))} value={v} onChange={setV} />
    </Sheet>
  );
}
