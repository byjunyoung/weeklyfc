// 단톡방 명단 붙여 넣기 — 투표 명단이나 지난 팀 공지를 그대로 넣으면 온 사람(과 팀)으로 읽는다.
import { Button } from '@astryxdesign/core/Button';
import { Selector } from '@astryxdesign/core/Selector';
import { TextArea } from '@astryxdesign/core/TextArea';
import { useEffect, useMemo, useState } from 'react';
import { parseRoster, sameShort, type Alias, type Parsed } from '../../lib/kakao';
import type { Player } from '../../lib/types';
import { Sheet } from '../ui';
import { addAliases, aliases } from './memory';

export default function PasteRoster({ open, onClose, players, onApply }: { open: boolean; onClose: () => void; players: Player[]; onApply: (r: Parsed) => void }) {
  const [text, setText] = useState('');
  const [alias, setAlias] = useState<Alias>({});   // 이번에 고른 것까지
  const [asked, setAsked] = useState<string[]>([]);   // 고른 뒤에도 자리에 남아 바꿀 수 있게
  useEffect(() => { if (open) { setText(''); setAlias(aliases()); setAsked([]); } }, [open]);
  const r = useMemo(() => parseRoster(text, players, alias), [text, players, alias]);
  const ask = [...asked.filter((t) => t in alias && text.includes(t)), ...r.unknown];
  const total = r.picked.length + r.guests.length;
  const names = new Map(players.map((p) => [p.num, p.name]));
  const byName = [...players].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const pick = (t: string, v: string | null) => {
    if (!asked.includes(t)) setAsked([...asked, t]);
    const next = { ...alias };
    if (v == null) delete next[t]; else next[t] = Number(v);
    setAlias(next);
  };
  const apply = () => {
    // 이름이 겹치는 사람은 매번 다를 수 있어 기억하지 않는다. 용병도 그날뿐이다.
    addAliases(Object.fromEntries(asked.filter((t) => alias[t] > 0 && sameShort(t, players).length === 0).map((t) => [t, alias[t]])));
    onApply(r); onClose();
  };
  return (
    <Sheet title="명단 붙여넣기" isOpen={open} onClose={onClose}
      footer={<Button label={total ? `${total}명 적용` : '적용'} variant="primary" size="lg" isDisabled={!total} onClick={apply} />}>
      <TextArea label="단톡방 글" description="참석 명단이나 팀 공지를 그대로 붙여 넣으세요. 조끼별로 나뉜 글이면 팀까지 채웁니다." rows={7} value={text} onChange={setText} placeholder={'길동\n철수\n영희 용병+2'} />
      {ask.length > 0 && (
        <div className="stack-sm">
          <h3>확인할 이름 {r.unknown.length}개</h3>
          {ask.map((t) => {
            const near = sameShort(t, players);
            return <Selector key={t} label={near.length ? `${t} (${near.length}명)` : t} size="lg" placeholder="선택하지 않으면 제외" hasClear value={t in alias ? String(alias[t]) : null} onChange={(v: string | null) => pick(t, v)}
              options={[...(near.length ? near : byName).map((p) => ({ value: String(p.num), label: p.name })), { value: '0', label: '용병' }]} />;
          })}
        </div>
      )}
      {total > 0 && <p className="muted">{[r.teams != null && `${new Set(Object.values(r.assign)).size}팀`, r.picked.map((n) => names.get(n)).join(', '), r.guests.length > 0 && `용병 ${r.guests.length}명`].filter(Boolean).join(' · ')}</p>}
    </Sheet>
  );
}
