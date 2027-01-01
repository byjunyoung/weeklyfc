// 홈의 「관리자 할 일」(2026-12-31). 빠진 것마다 한 줄이고, 누르면 하나는 바로 그 화면으로, 여럿은 시트의 목록으로 간다. 관리자에게만 보인다.
import { Icon } from '@astryxdesign/core/Icon';
import { useEffect, useState } from 'react';
import { todos } from '../../lib/adminTodo';
import { calendarState, claimedNums, fetchPhones, type CalendarState } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { inviteText } from '../../lib/kakao';
import type { Data } from '../../lib/types';
import { href } from '../../lib/url';
import CopySheet from '../kakao/CopySheet';
import { Section, Sheet } from '../ui';
import CalendarSheet from './CalendarSheet';

const Next = () => <Icon icon="chevronRight" size="sm" color="secondary" />;
const Line = ({ title, note }: { title: string; note?: string }) => <><span>{title}</span><span className="row-end">{note}<Next /></span></>;

export default function AdminTodo({ data }: { data: Data }) {
  // 다 읽은 뒤에 한 번만 그린다. 줄이 하나씩 끼어들면 아래 화면이 밀린다
  const [got, setGot] = useState<{ phones: Set<number> | null; left: number; cal: CalendarState | null } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const phones = fetchPhones().then((r) => { const k = Object.keys(r).map(Number); return k.length ? new Set(k) : null; }).catch(() => null);
    const left = claimedNums().then((r) => data.players.filter((p) => !r.includes(p.num)).length).catch(() => 0);
    const cal = calendarState().catch(() => null);
    Promise.all([phones, left, cal]).then(([p, l, c]) => { if (live) setGot({ phones: p, left: l, cal: c }); });
    return () => { live = false; };
  }, [data.players]);
  if (!got) return null;
  const list = todos(data, seoulToday(), got.phones);
  const cal = got.cal && (!got.cal.connected || got.cal.note) ? got.cal : null;   // 잘 읽히고 있으면 보이지 않는다
  if (!list.length && !got.left && !cal) return null;
  const close = () => setOpen(null);
  return (
    <Section title="할 일" admin>
      <ul className="rows">
        {list.map((t) => (
          <li key={t.key}>{t.items.length === 1
            ? <a className="row line-row" href={href(t.items[0].to)}><Line title={t.title} note={t.items[0].label} /></a>
            : <button type="button" className="row line-row" onClick={() => setOpen(t.key)}><Line title={t.title} note={`${t.items.length}${t.unit}`} /></button>}</li>
        ))}
        {cal && <li><button type="button" className="row line-row" onClick={() => setOpen('calendar')}><Line title="캘린더" note={cal.connected ? '확인 필요' : '연결 전'} /></button></li>}
        {got.left > 0 && <li><button type="button" className="row line-row" onClick={() => setOpen('invite')}><Line title="홈페이지 로그인 전" note={`${got.left}명`} /></button></li>}
      </ul>
      {list.map((t) => (
        <Sheet key={t.key} title={t.title} isOpen={open === t.key} onClose={close}>
          <ul className="rows">{t.items.map((x) => <li key={x.to}><a className="row line-row" href={href(x.to)}><Line title={x.label} /></a></li>)}</ul>
        </Sheet>
      ))}
      {got.cal && <CalendarSheet state={got.cal} open={open === 'calendar'} onClose={close} onDone={(c) => setGot({ ...got, cal: c })} />}
      <CopySheet title="로그인 안내" open={open === 'invite'} onClose={close} text={open === 'invite' ? inviteText(location.origin + href('/?login=1')) : ''} />
    </Section>
  );
}
