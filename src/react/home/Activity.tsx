// 홈의 「최근 활동」. 누가 무엇을 남겼는지만 보이고 내용은 보이지 않는다. 팀원에게 익명인 티어 대결은 서버가 보내지 않는다.
import { useEffect, useState } from 'react';
import { ago } from '../../lib/adminStats';
import { fetchActivity, type Act, type Activity } from '../../lib/api';
import { matchLabel } from '../../lib/matches';
import type { Player } from '../../lib/types';
import { href } from '../../lib/url';
import { Face, Section, Sheet } from '../ui';

const SHOWN = 4;
// 해가 막 바뀌어도 지난달 경기에는 연도를 붙이지 않는다. 오래된 경기에만 붙인다.
const day = (ymd: string): string => matchLabel(ymd, Date.now() - Date.parse(ymd) < 300 * 864e5 ? Number(ymd.slice(0, 4)) : 0).replace(/ \(.\)$/, '');
const say = (a: Act): string => (a.kind === 'join' ? '홈페이지에 합류' : `${day(a.date)} 경기에 ${a.kind === 'reply' ? '댓글' : '피드백'}\u00A0${a.n}개`);

function Rows({ list, players, wide }: { list: Act[]; players: Player[]; wide?: boolean }) {
  const now = Date.now();
  return (
    <ol className={wide ? 'rows act-wide' : 'rows'}>
      {list.map((a) => {
        const p = players.find((x) => x.num === a.num)!;
        return (
          <li key={`${a.kind}${a.num}${a.at}`}>
            <a className="row act-row" href={href(a.match == null ? `/squad/${a.num}/` : `/matches/scenes/?id=${a.match}`)}>
              <Face p={p} size={28} /><span><b>{p.name}</b> {say(a)}</span><span className="row-end muted">{ago(a.at, now)}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}

export default function ActivityPanel({ players }: { players: Player[] }) {
  const [got, setGot] = useState<Activity | null>(null);
  const [all, setAll] = useState(false);
  useEffect(() => {
    let live = true;
    fetchActivity().then((r) => { if (live) setGot(r); }).catch(() => {});   // 못 읽으면 칸만 안 보인다
    return () => { live = false; };
  }, []);
  const list = got?.list.filter((a) => players.some((p) => p.num === a.num)) ?? [];
  if (!got || !list.length) return null;
  const each = list.filter((a, i) => list.findIndex((b) => b.num === a.num) === i);   // 홈에는 사람마다 가장 최근 것 하나
  return (
    <Section title="최근 활동" aside={list.length > Math.min(each.length, SHOWN) && <button type="button" className="link" aria-haspopup="dialog" onClick={() => setAll(true)}>전체 활동</button>}>
      {got.week.n > 0 && <p className="muted">최근 7일 동안 {got.week.people}명이 피드백 {got.week.n}개를 남겼습니다.</p>}
      <Rows list={each.slice(0, SHOWN)} players={players} wide />
      <Sheet title="최근 활동" isOpen={all} onClose={() => setAll(false)}><Rows list={list} players={players} /></Sheet>
    </Section>
  );
}
