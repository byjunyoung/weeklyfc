// 상단바 의견. 팀원이 적은 글은 관리자에게 메일로 간다. 익명이면 서버도 누가 썼는지 남기지 않는다.
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useState } from 'react';
import { addSuggestion } from '../../lib/api';
import { Sheet, useNotify } from '../ui';

export default function SuggestBox() {
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await addSuggestion(body, anon);
      setOpen(false); setBody(''); setAnon(false);
      notify.ok('의견을 보냈습니다');
    } catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <Button label="의견" id="suggest-btn" variant="ghost" onClick={() => setOpen(true)} />
      <Sheet title="의견" isOpen={open} onClose={() => setOpen(false)} locked={busy}
        footer={<Button label="전송" variant="primary" size="lg" isLoading={busy} isDisabled={!body.trim()} onClick={send} />}>
        <TextArea label="내용" description="홈페이지 개선, 구단 운영 등 무엇이든 적어 주세요." rows={6} maxLength={2000} value={body} onChange={setBody} isDisabled={busy} />
        <Switch label="익명으로 전송" description={anon ? '이름을 저장하지 않고, 관리자에게는 「익명」으로 갑니다.' : '이름과 함께 관리자에게 갑니다.'} value={anon} onChange={setAnon} isDisabled={busy} />
      </Sheet>
    </>
  );
}
