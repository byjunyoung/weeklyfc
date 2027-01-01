// src/react/squad/SquadApp.tsx — 명단. 이름을 찾고, 누르면 선수 상세로 간다. 관리자는 여기서 선수를 추가한다.
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useState } from 'react';
import { AdminButton } from '../admin';
import { tierByNum } from '../../lib/card';
import { ovr } from '../../lib/stats';
import { titleOf } from '../../lib/titles';
import { href } from '../../lib/url';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Seg, useMedia } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import AddPlayerModal from './AddPlayerModal';
import { byOvr, POS_FILTER, type PosFilter } from './model';

type Sort = 'ovr' | 'name' | 'jersey';
const SORTS: Array<{ value: Sort; label: string }> = [{ value: 'ovr', label: '종합순' }, { value: 'name', label: '이름순' }, { value: 'jersey', label: '번호순' }];

function Squad() {
  const { data } = useData();
  const admin = useAdmin();
  const wide = useMedia('(min-width: 641px)');
  const [pos, setPos] = useState<PosFilter>('ALL');
  const [sort, setSort] = useState<Sort>('ovr');
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;

  const tiers = tierByNum(data.players);
  const found = byOvr(data.players.filter((p) => (pos === 'ALL' || p.pos === pos) && (!q.trim() || p.name.includes(q.trim()))));
  const rows = sort === 'ovr' ? found : found.sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name, 'ko') : a.jersey - b.jersey));

  return (
    <div className="stack">
      <div className="with-btn is-wrap">
        <TextInput label="이름 찾기" isLabelHidden placeholder="이름 찾기" size="lg" type="search" hasClear value={q} onChange={setQ} />
        {admin && <AdminButton label="등록 링크" size="lg" href={href('/join/')} />}
        {admin && <AdminButton label="선수 추가" size="lg" onClick={() => setAdding(true)} />}
      </div>
      <div className="bar">
        <Seg label="포지션" value={pos} onChange={setPos} options={POS_FILTER} />
        <Seg label="정렬" value={sort} onChange={setSort} options={SORTS} />
      </div>
      {rows.length === 0 ? <EmptyState title="찾는 선수가 없습니다" description="이름이나 포지션을 바꿔 보세요." isCompact /> : (
        <ul className="rows panel">
          {rows.map((p) => {
            const title = titleOf(p, data.players)?.name;
            return (
              <li key={p.num}>
                <a className="row" href={href(`/squad/${p.num}/`)}>
                  <Face p={p} /><b>{p.name}</b>
                  <span className="muted">{[p.pos || '포지션 미정', wide && p.detail, title].filter(Boolean).join(' · ')}</span>
                  <span className="row-end">{ovr(p) ? <><b>{ovr(p)}</b> <span className="muted">{tiers.get(p.num)}</span></> : <span className="muted">능력치 없음</span>}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {admin && <AddPlayerModal open={adding} onClose={() => setAdding(false)} players={data.players} />}
    </div>
  );
}

export default function SquadApp() {
  return <ThemeRoot><Squad /></ThemeRoot>;
}
