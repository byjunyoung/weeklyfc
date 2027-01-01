// 선수 상세. 이름·포지션·연락처, 능력치와 칭호, 능력치 기록. 벌금·봉사는 여기 두지 않는다(2026-09-23 사용자 결정).
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useEffect, useState } from 'react';
import { AdminButton } from '../admin';
import { fetchFull, fetchPhones } from '../../lib/api';
import { tierByNum } from '../../lib/card';
import { ovr, STAT_KO } from '../../lib/stats';
import { rivalPairs } from '../../lib/tier';
import { titleCatalog, titleDetail } from '../../lib/titles';
import { STAT_KEYS, type Player } from '../../lib/types';
import { href } from '../../lib/url';
import FirstStats from './FirstStats';
import JerseyModal from '../JerseyModal';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section, Sheet, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import EditSheet from './EditSheet';
import MyRecord from './MyRecord';
import StatHistory from './StatHistory';

function Detail({ num }: { num: number }) {
  const notify = useNotify();
  const { data } = useData();
  const admin = useAdmin();
  const me = useMeInfo();
  const [full, setFull] = useState<Player | null>(null);   // 편집 중인 선수. null 이면 닫힘
  const [opening, setOpening] = useState(false);
  const [jerseyOpen, setJerseyOpen] = useState(false);
  const [catalogOpen, setCatalogOpen] = useState(false);
  // 연락처는 이름을 고른 팀원과 관리자에게만(2026-11-03). 서버가 다시 가린다.
  const [phone, setPhone] = useState('');
  useEffect(() => {
    if (me.num == null && !me.admin) { setPhone(''); return; }
    fetchPhones().then((m) => setPhone(m[num] ?? '')).catch(() => setPhone(''));
  }, [me.num, me.admin, num]);

  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;
  const player = data.players.find((p) => p.num === num);
  if (!player) return <EmptyState title="이 번호의 선수가 없습니다" actions={<Button label="명단" size="lg" href={href('/squad/')} />} />;

  const openEdit = async () => {
    setOpening(true);
    // 전화번호·메모를 못 읽은 채 저장하면 빈 값으로 덮인다. 못 읽으면 편집을 열지 않는다.
    try {
      const f = (await fetchFull()).players.find((x) => x.num === num);
      if (!f) throw new Error();
      setFull(f);
    } catch { notify.error('전화번호와 메모를 못 불러와 편집을 열 수 없습니다. 다시 시도해 주세요'); }
    finally { setOpening(false); }
  };

  const isMine = me.num === num;
  const placed = ovr(player) > 0;   // 능력치 0 = 아직 안 정함
  const tier = tierByNum(data.players).get(num);
  const title = titleDetail(player, data.players);
  const rival = data.players.find((p) => p.num === rivalPairs(data.players).get(num));
  const place = href(`/squad/place/?num=${num}`);

  return (
    <div className="stack">
      <a className="back" href={href('/squad/')}>명단</a>
      <div className="who-head">
        <Face p={player} size={64} />
        <div>
          <h1 className="page-title">{player.name}</h1>
          <p className="muted">{[player.pos || '포지션 미정', player.detail, player.foot].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      {(isMine || admin || phone) && (
        <div className="bar">
          {phone && <Button label="전화" size="lg" href={`tel:${phone.replace(/[^\d+]/g, '')}`} />}
          {isMine && <Button label="등번호 변경" size="lg" onClick={() => setJerseyOpen(true)} />}
          {admin && <AdminButton label="편집" size="lg" isLoading={opening} onClick={openEdit} />}
        </div>
      )}
      {player.note && <p className="muted">{player.note}</p>}

      {isMine && <MyRecord data={data} num={num} />}
      <Section title="능력치" aside={placed && <span>종합 <b>{ovr(player)}</b>{tier ? `, ${tier} 티어` : ''}</span>}>
        {placed ? (
          <>
            <dl className="stats">
              {STAT_KEYS.map((k) => (
                <div key={k}><dt>{STAT_KO[k]}</dt><dd><b>{player[k]}</b><i aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, player[k]))}%` }} /></i></dd></div>
              ))}
            </dl>
            <div className="inline-cta">
              {title
                ? <p><b className="title-tag">{title.title.name}</b> <span className="muted">{title.title.desc}</span></p>
                : <p className="muted">아직 칭호가 없습니다</p>}
              <Button label="칭호 목록" onClick={() => setCatalogOpen(true)} />
            </div>
            {rival && <p>라이벌 <a href={href(`/squad/${rival.num}/`)}>{rival.name}</a></p>}
            <div className="bar">
              <Button label="이 선수로 티어 대결" size="lg" href={href(`/tier/?num=${num}`)} />
              {admin && <AdminButton label="재배치" size="lg" href={place} />}
            </div>
          </>
        ) : (
          isMine ? <FirstStats players={data.players} /> : <>
            <p className="muted">{player.name} 선수가 아직 능력치를 정하지 않았습니다.</p>
            {admin && <AdminButton label="능력치 입력" size="lg" href={place} />}
          </>
        )}
      </Section>
      <StatHistory player={player} />

      <Sheet title="칭호 목록" isOpen={catalogOpen} onClose={() => setCatalogOpen(false)}>
        <p className="muted">한 능력치가 팀 상위 5% 수준이고 그 선수 안에서도 두드러질 때 붙습니다. 능력치가 바뀌면 생기거나 사라집니다.</p>
        {titleCatalog().map((g) => (
          <div key={g.group}>
            <h3>{g.group}</h3>
            <dl className="kv">{g.items.map((it) => <div key={it.title.name}><dt>{it.title.name}</dt><dd>{it.title.desc} <span className="muted">{it.need.length === 6 ? '전 항목' : it.need.map((k) => STAT_KO[k]).join(', ')}</span></dd></div>)}</dl>
          </div>
        ))}
      </Sheet>
      {isMine && <JerseyModal open={jerseyOpen} onClose={() => setJerseyOpen(false)} players={data.players} num={num} />}
      {admin && <EditSheet full={full} onClose={() => setFull(null)} players={data.players} isMine={isMine} />}
    </div>
  );
}

export default function PlayerDetail({ num }: { num: number }) {
  return <ThemeRoot><Detail num={num} /></ThemeRoot>;
}
