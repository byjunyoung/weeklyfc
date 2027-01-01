// 내 선수 화면에서 본인에게만 보이는 칸. 받은 피드백과 내가 뛴 경기.
import { useEffect, useState } from 'react';
import { fetchMyFeedbackList, type GotScene } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import type { Data } from '../../lib/types';
import { href } from '../../lib/url';
import { attendance, monthly, playedBy } from '../home/model';
import GotList from '../matches/GotList';
import { MatchItem } from '../matches/MatchItem';
import { Section } from '../ui';
import { useNotices } from '../useNotices';

export default function MyRecord({ data, num }: { data: Data; num: number }) {
  const { fresh } = useNotices();
  const [got, setGot] = useState<GotScene[]>([]);
  useEffect(() => {
    let live = true;
    fetchMyFeedbackList().then((r) => { if (live) setGot(r); }).catch(() => {});
    return () => { live = false; };
  }, [num]);
  const today = seoulToday(), year = Number(today.slice(0, 4));
  const past = data.matches.filter((m) => m.date <= today);
  const join = attendance(past, data.players);
  const mine = playedBy(past, num);
  const unread = got.filter((s) => s.fresh).length;
  return (
    <>
      {got.length > 0 && (
        <Section title={`받은 피드백 ${got.length}개`} aside={<a href={href('/matches/?mine=1')}>전체 피드백</a>}>
          {unread > 0 && <p>안 읽은 피드백 <b>{unread}개</b></p>}
          <GotList list={got.slice(0, 3)} year={year} />
        </Section>
      )}
      {join && mine.length > 0 && (
        <Section title="내가 뛴 경기" aside={<a href={href('/matches/?played=1')}>전체 {mine.length}개</a>}>
          <p>{join.year}년 <b>{join.rows.find((x) => x.num === num)?.count ?? 0}</b> / {join.total}경기</p>
          <ol className="months" aria-label={`${join.year}년 월별 참가`}>
            {monthly(past, num, join.year).map((m) => (
              <li key={m.month} aria-label={m.total ? `${m.month}월 ${m.total}경기 중 ${m.count}경기` : `${m.month}월 경기 없음`}>
                <b aria-hidden="true">{m.total ? m.count : ''}</b>
                <i aria-hidden="true">{m.total > 0 && <i style={{ blockSize: `${(m.count / m.total) * 100}%` }} />}</i>
                <span className="muted" aria-hidden="true">{m.month}</span>
              </li>
            ))}
          </ol>
          <div className="match-rail">{mine.slice(0, 6).map((m) => <MatchItem key={m.id} m={m} year={year} note="" fresh={fresh[m.id]} />)}</div>
        </Section>
      )}
    </>
  );
}
