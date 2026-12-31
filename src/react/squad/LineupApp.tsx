// src/react/squad/LineupApp.tsx — 라인업. 폰에서는 피치 아래에 명단, 넓은 화면에서는 나란히 둔다.
// 자리를 누르고 선수를 고르거나, 선수를 끌어서 옮긴다. 초안은 이 기기(localStorage)에만 남는다.
import { Button } from '@astryxdesign/core/Button';
import { Selector } from '@astryxdesign/core/Selector';
import { useEffect, useState } from 'react';
import { MAX_COUNT, MIN_COUNT, SHAPES, type PitchKind } from '../../lib/formation';
import * as L from '../../lib/lineup';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section, Seg, useMedia, useNotify } from '../ui';
import { useData } from '../useData';
import { byOvr, POS_FILTER, type PosFilter } from './model';
import Pitch from './Pitch';
import ShareModal from './ShareModal';
import { useLineup } from './useLineup';

// 가로 피치는 높이가 모자라면 자리가 겹친다. 두 칸 배치가 되는 폭부터만 눕힌다.
const LAND_QUERY = '(min-width: 1100px)';

function Lineup() {
  const notify = useNotify();
  const { data } = useData();
  const { st, commit } = useLineup(data?.players);

  const [selected, setSelected] = useState<number | null>(null);
  const [pos, setPos] = useState<PosFilter>('ALL');
  const [shareOpen, setShareOpen] = useState(false);
  const land = useMedia(LAND_QUERY);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && selected !== null) setSelected(null); };
    document.addEventListener('keydown', onEsc);
    return () => document.removeEventListener('keydown', onEsc);
  }, [selected]);

  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;

  const rows = byOvr(data.players.filter((p) => pos === 'ALL' || p.pos === pos));
  const filled = st.slots.filter((x) => x != null).length;

  function onPick(num: number): void {
    const r = L.tapPlayer(st, num, selected);
    if (r.result === 'full') { notify.error('자리가 다 찼습니다. 바꿀 자리를 먼저 누르세요'); return; }
    setSelected(null);
    commit(r.state);
  }
  function onTapSlot(idx: number): void {
    if (selected === null) { setSelected(idx); return; }
    if (selected === idx) { setSelected(null); return; }
    const a = selected;
    setSelected(null);
    commit(L.swap(st, a, idx));
  }
  function onSwap(a: number, b: number): void { setSelected(null); commit(L.swap(st, a, b)); }

  const hint = selected !== null ? `${L.slotsOf(st)[selected].label} 자리에 넣을 선수를 고르세요. 다른 자리를 누르면 서로 바뀝니다.`
    : '자리를 누르고 선수를 고르세요. 선수를 끌어서 옮길 수도 있습니다.';

  return (
    <div className="stack">
      <div className="bar">
        <Seg label="경기장" value={st.pitch} onChange={(v) => commit(L.setPitch(st, v))}
          options={[{ label: '풋살', value: 'futsal' as PitchKind }, { label: '축구', value: 'soccer' as PitchKind }]} />
        <Selector label="인원" isLabelHidden size="lg" value={String(st.count)} onChange={(v) => { setSelected(null); commit(L.setCount(st, Number(v))); }}
          options={Array.from({ length: MAX_COUNT - MIN_COUNT + 1 }, (_, i) => ({ value: String(MIN_COUNT + i), label: `${MIN_COUNT + i}명` }))} />
        <Selector label="포메이션" isLabelHidden size="lg" value={st.shape} onChange={(v) => { setSelected(null); commit(L.setShape(st, v)); }}
          options={SHAPES[st.count].map((k) => ({ value: k, label: k }))} />
      </div>
      <div className="bd">
        <div className="stack-sm">
          <Pitch st={st} players={data.players} selected={selected} land={land}
            onTapSlot={onTapSlot} onSwap={onSwap} onMoveSlot={(idx, pt) => commit(L.moveSlot(st, idx, pt))}
            onDeselect={() => setSelected(null)} />
          <p className="muted" aria-live="polite">{hint}</p>
          <div className="bar">
            <Button label="자동 배치" size="lg" onClick={() => { setSelected(null); commit(L.autoFill(st, data.players)); }} />
            <Button label="이미지 공유" variant="primary" size="lg" onClick={() => setShareOpen(true)} />
          </div>
        </div>
        <Section title="선수" aside={<span className="muted">선발 {filled}/{st.count}</span>}>
          <Seg label="포지션" value={pos} onChange={setPos} options={POS_FILTER} />
          <div className="chips">
            {rows.map((p) => (
              <button type="button" key={p.num} className="chip" aria-pressed={L.isStarter(st, p.num)} onClick={() => onPick(p.num)}><Face p={p} size={24} />{p.name}</button>
            ))}
          </div>
        </Section>
      </div>
      <ShareModal open={shareOpen} onClose={() => setShareOpen(false)} st={st} players={data.players} onSetTitle={(t) => commit(L.setTitle(st, t))} />
    </div>
  );
}

export default function LineupApp() {
  return <ThemeRoot><Lineup /></ThemeRoot>;
}
