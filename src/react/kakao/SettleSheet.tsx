// 구장비·음료값 정산 글. 돈은 다루지 않고 나눈 금액과 이름만 적는다. 계좌는 이 기기에만 남는다.
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Selector } from '@astryxdesign/core/Selector';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useMemo, useState } from 'react';
import { payersOf, settleText } from '../../lib/kakao';
import { playerKey } from '../../lib/teams';
import type { Match } from '../../lib/types';
import { useMe } from '../useMe';
import CopySheet from './CopySheet';
import { recall, remember } from './memory';

export default function SettleSheet({ open, onClose, m }: { open: boolean; onClose: () => void; m: Match }) {
  const me = useMe();
  const all = useMemo(() => payersOf(m), [m]);
  const [drink, setDrink] = useState<number | null>(null);
  const [court, setCourt] = useState<number | null>(null);
  const [out, setOut] = useState<string[]>([]);
  const [payer, setPayer] = useState<string | null>(null);
  const [account, setAccount] = useState('');
  useEffect(() => {
    if (!open) return;
    setDrink(null); setCourt(null); setAccount(recall('account'));
    setOut(all.filter((p) => p.guest).map((p) => p.key));   // 용병은 빼고 나누는 것이 보통이다
    setPayer(me != null && all.some((p) => p.key === playerKey(me)) ? playerKey(me) : null);
  }, [open, all, me]);
  const people = all.filter((p) => !out.includes(p.key));
  const guests = all.filter((p) => p.guest);
  const text = useMemo(() => ((court ?? 0) + (drink ?? 0) > 0 && people.length ? settleText({ date: m.date, costs: [{ label: '구장', amount: court ?? 0 }, { label: '음료', amount: drink ?? 0 }],
    people, payer: payer ?? '', account, guestsOut: guests.length > 0 && guests.every((g) => out.includes(g.key)) }) : ''), [court, drink, out, payer, account, m]);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <CopySheet title="정산" open={open} onClose={onClose} text={text} onCopied={() => remember('account', account.trim())}>
      <div className="two">
        <NumberInput label="음료값" size="lg" min={0} isIntegerOnly hasClear value={drink} onChange={(v: number | null) => setDrink(v)} />
        <NumberInput label="구장비" size="lg" min={0} isIntegerOnly hasClear value={court} onChange={(v: number | null) => setCourt(v)} />
      </div>
      <TextInput label="받을 계좌" description="이 기기에만 저장됩니다" size="lg" placeholder="은행 계좌번호 이름" value={account} onChange={setAccount} />
      <Selector label="먼저 낸 사람" size="lg" placeholder="선택 안 함" hasClear value={payer} onChange={(v: string | null) => setPayer(v)} options={people.map((p) => ({ value: p.key, label: p.name }))} />
      <div className="field"><span>나눌 사람 {people.length}명</span>
        <div className="chips">{all.map((p) => <button key={p.key} type="button" className="chip" aria-pressed={!out.includes(p.key)} onClick={() => setOut(out.includes(p.key) ? out.filter((k) => k !== p.key) : [...out, p.key])}>{p.name}</button>)}</div>
      </div>
    </CopySheet>
  );
}
