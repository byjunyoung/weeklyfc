// 구글 「위클리」 캘린더 연결(관리자). 주소는 서버에만 저장되고 다시 보여 주지 않는다.
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useState } from 'react';
import { setCalendar, type CalendarState } from '../../lib/api';
import { Sheet, useNotify } from '../ui';

export default function CalendarSheet({ state, open, onClose, onDone }: { state: CalendarState; open: boolean; onClose: () => void; onDone: (s: CalendarState) => void }) {
  const notify = useNotify();
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const onSave = async () => {
    setBusy(true);
    try { const s = await setCalendar(url.trim()); onDone(s); setUrl(''); onClose(); notify.ok(`캘린더 연결됨, 예정된 경기 ${s.count}개`); }
    catch (e) { notify.error((e as Error).message); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title="캘린더 연결" isOpen={open} onClose={onClose} locked={busy}
      footer={<Button label="연결" variant="primary" size="lg" isLoading={busy} isDisabled={!url.trim()} onClick={onSave} />}>
      {state.note && <p>{state.note}</p>}
      <p className="muted">PC의 구글 캘린더에서 위클리 캘린더의 설정 및 공유를 열고, 맨 아래 「iCal 형식의 비공개 주소」를 복사해 넣습니다.</p>
      <TextInput label="비공개 주소" size="lg" autoComplete="off" placeholder="https://calendar.google.com/calendar/ical/" value={url} onChange={setUrl} />
    </Sheet>
  );
}
