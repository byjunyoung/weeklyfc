// 상단바 알림. 누르면 목록이 열리고, 열면 읽은 것으로 남긴다.
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { Switch } from '@astryxdesign/core/Switch';
import { useState } from 'react';
import { readNotices, setMail } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { matchLabel } from '../../lib/matches';
import { href } from '../../lib/url';
import { Sheet, useNotify } from '../ui';
import { useNotices } from '../useNotices';

const Bell = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 10a6 6 0 0 1 12 0c0 4.5 2 6 2 6H4s2-1.5 2-6M10 19.5a2.2 2.2 0 0 0 4 0" />
  </svg>
);

export default function NoticeBell() {
  const { list, mail } = useNotices();
  const notify = useNotify();
  const [mailOn, setMailOn] = useState<boolean | null>(null);
  const onMail = (on: boolean) => {
    setMailOn(on);
    setMail(on).catch(() => { setMailOn(!on); notify.error('메일 설정을 바꾸지 못했습니다'); });
  };
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const fresh = read ? 0 : list.filter((n) => n.fresh).length;
  const year = Number(seoulToday().slice(0, 4));
  const onOpen = () => {
    setOpen(true);
    if (fresh) readNotices().then(() => setRead(true)).catch(() => {});
  };
  return (
    <>
      <span className="bell">
        <Button label={fresh ? `알림, 새 알림 ${fresh}개` : '알림'} id="bell-btn" variant="ghost" isIconOnly icon={<Bell />} onClick={onOpen} />
        {fresh > 0 && <i className="bell-dot" aria-hidden="true" />}
      </span>
      <Sheet title="알림" isOpen={open} onClose={() => setOpen(false)}>
        {list.length === 0 && <p className="muted">받은 피드백, 댓글, 내 티어 변경, 경기 일정이 여기에 모입니다.</p>}
        {list.length > 0 && <ul className="rows" id="bell-list">
          {list.map((n) => (
            <li key={n.id}><a className="row sc-item note-row" href={href(n.url)}>
              <span className="notice-title">{n.title}</span>
              <span className="sc-meta">{matchLabel(n.date, year)}{n.fresh && <> <Badge variant="info" label="NEW" /></>}</span>
            </a></li>
          ))}
        </ul>}
        <Switch label="메일로 받기" description="받은 피드백과 댓글만 보냅니다." value={mailOn ?? mail} onChange={onMail} />
      </Sheet>
    </>
  );
}
