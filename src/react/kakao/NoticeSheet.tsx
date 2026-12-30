// 경기 전날 단톡방에 올리는 공지. 팀·당번은 저장된 것에서 채우고, 시간과 구장은 지난번 값을 기억한다.
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useMemo, useState } from 'react';
import { seoulToday } from '../../lib/html';
import { noticeText } from '../../lib/kakao';
import { rotationFor } from '../../lib/rotation';
import { PLACES } from '../../lib/rules';
import type { Data, Match } from '../../lib/types';
import { href } from '../../lib/url';
import CopySheet from './CopySheet';
import { recall, remember } from './memory';

export default function NoticeSheet({ open, onClose, m, data }: { open: boolean; onClose: () => void; m: Match; data: Data }) {
  const [time, setTime] = useState('');
  const [place, setPlace] = useState('');
  const [memo, setMemo] = useState('');
  useEffect(() => { if (open) { setTime(recall('time')); setPlace(recall('place')); setMemo(''); } }, [open]);
  const text = useMemo(() => {
    if (!open) return '';
    const [y, mo] = m.date.split('-').map(Number), duty = rotationFor(data.players, data.rotation, y, mo);
    return noticeText({ m, today: seoulToday(), time: time.trim(), place: place.trim(), duty: [duty.p1, duty.p2], memo, link: location.origin + href(`/matches/scenes/?id=${m.id}`) });
  }, [open, m, data, time, place, memo]);
  return (
    <CopySheet title="경기 공지" open={open} onClose={onClose} text={text} onCopied={() => { remember('time', time.trim()); remember('place', place.trim()); }}>
      <div className="two">
        <TextInput label="시간" size="lg" placeholder="예: 10시" value={time} onChange={setTime} />
        <TextInput label="구장" size="lg" placeholder="예: 모란공원" value={place} onChange={setPlace} />
      </div>
      <div className="chips" role="group" aria-label="자주 가는 구장">
        {PLACES.map((x) => <button key={x} type="button" className="chip" aria-pressed={place === x} onClick={() => setPlace(place === x ? '' : x)}>{x}</button>)}
      </div>
      <TextArea label="덧붙일 말" rows={2} placeholder="예: 날씨가 추우니 따뜻하게 입고 오세요" value={memo} onChange={setMemo} />
    </CopySheet>
  );
}
