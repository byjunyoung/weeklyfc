// 경기 전날 단톡방에 올리는 공지. 팀·시간·구장·당번을 저장된 것에서 채운다. 여기서 적는 것은 덧붙일 말뿐이다.
import { TextArea } from '@astryxdesign/core/TextArea';
import { useEffect, useMemo, useState } from 'react';
import { seoulToday } from '../../lib/html';
import { noticeText } from '../../lib/kakao';
import { rotationFor } from '../../lib/rotation';
import { href } from '../../lib/url';
import CopySheet from './CopySheet';
import type { SheetProps } from './messages';

export default function NoticeSheet({ open, onClose, m, data }: SheetProps) {
  const [memo, setMemo] = useState('');
  useEffect(() => { if (open) setMemo(''); }, [open]);
  const text = useMemo(() => {
    if (!open) return '';
    const [y, mo] = m.date.split('-').map(Number), duty = rotationFor(data.players, data.rotation, y, mo);
    return noticeText({ m, today: seoulToday(), duty: [duty.p1, duty.p2], memo, link: location.origin + href(`/matches/scenes/?id=${m.id}`) });
  }, [open, m, data, memo]);
  return (
    <CopySheet title="경기 공지" open={open} onClose={onClose} text={text}>
      <TextArea label="덧붙일 말" rows={2} placeholder="예: 날씨가 추우니 따뜻하게 입고 오세요" value={memo} onChange={setMemo} />
    </CopySheet>
  );
}
