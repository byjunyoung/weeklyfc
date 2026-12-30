// src/react/squad/AddPlayerModal.tsx — 명단에서 바로 선수 추가(2026-09-28). 능력치는 여기서 넣지 않는다 —
// 저장 뒤 배치 대결(/squad/place/)에서 기존 선수들과 비교해 정한다(스펙 2026-09-28-admin-roster-design.md §3).
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { serializePlayer, write, refresh } from '../../lib/api';
import { FOOT_OPTIONS } from '../../lib/card';
import { parseIntro } from '../../lib/kakao';
import type { Player } from '../../lib/types';
import { href } from '../../lib/url';
import { newPlayer, nextFreeJersey, POS_OPTIONS } from './model';
import NumberPicker from './NumberPicker';
import { Seg, Sheet, useNotify } from '../ui';

export default function AddPlayerModal({ open, onClose, players }: { open: boolean; onClose: () => void; players: Player[] }) {
  const notify = useNotify();
  const [intro, setIntro] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [detail, setDetail] = useState('');
  const [pos, setPos] = useState<Player['pos']>('');
  const [foot, setFoot] = useState<string>('오른발');
  const [jersey, setJersey] = useState<number | null>(null);
  // 열 때마다 빈 칸으로 시작한다. 등번호는 안 쓰는 가장 작은 번호를 미리 고른다.
  useEffect(() => { if (open) { setIntro(''); setPhone(''); setDetail(''); setName(''); setPos(''); setFoot('오른발'); setJersey(nextFreeJersey(players)); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  // 단톡방 자기소개를 붙이면 아래 칸을 채운다. 못 읽은 칸은 그대로 둔다.
  const onIntro = (v: string) => {
    setIntro(v);
    const r = parseIntro(v);
    if (r.name) setName(r.name);
    if (r.phone) setPhone(r.phone);
    if (r.pos) { setPos(r.pos); setDetail(r.detail); }
    if (r.foot) setFoot(r.foot);
  };
  const [saving, setSaving] = useState<'place' | 'only' | null>(null);

  const save = async (then: 'place' | 'only') => {
    if (!name.trim()) { notify.error('이름을 넣어 주세요'); return; }
    if (jersey == null) { notify.error('등번호를 골라 주세요'); return; }
    const v = { name, jersey, pos, foot };
    setSaving(then);
    try {
      // 고유 번호는 화면이 정한다 — 낡은 명단으로 정하면 이미 있는 선수와 겹쳐 그 선수를 덮어쓴다(서버는 같은 num 이면 고친다).
      // 그래서 저장 직전에 명단을 새로 읽고, 못 읽으면 저장하지 않는다.
      const fresh = (await refresh()).players;
      if (fresh.some((p) => p.jersey === v.jersey)) { notify.error(`${v.jersey}번은 이미 쓰는 등번호입니다`); setSaving(null); return; }
      const np = { ...newPlayer(fresh, v), phone: phone.trim(), detail: detail.trim() };
      await write('writePlayer', serializePlayer(np));
      location.href = href(then === 'place' ? `/squad/place/?num=${np.num}` : `/squad/${np.num}/`);
    } catch (e) {
      notify.error((e as Error).message);
      setSaving(null);
    }
  };

  return (
    <Sheet title="선수 추가" isOpen={open} onClose={onClose} locked={!!saving} footer={<>
      <Button label="저장" size="lg" isDisabled={!!saving} isLoading={saving === 'only'} onClick={() => save('only')} />
      <Button label="저장 후 능력치 배치" variant="primary" size="lg" isDisabled={!!saving} isLoading={saving === 'place'} onClick={() => save('place')} />
    </>}>
      <TextArea label="단톡방 자기소개" description="붙여 넣으면 아래 칸이 채워집니다." rows={3} value={intro} onChange={onIntro} />
      <TextInput label="이름" size="lg" value={name} onChange={(v) => setName(v.slice(0, 20))} />
      <TextInput label="전화" description="본인 확인에 쓰이고 팀원에게만 보입니다" size="lg" type="tel" value={phone} onChange={setPhone} />
      <div className="field"><span>포지션</span><Seg label="포지션" value={pos} onChange={setPos} options={POS_OPTIONS} /></div>
      <TextInput label="세부 포지션" size="lg" placeholder="예: WB, CM" value={detail} onChange={setDetail} />
      <div className="field"><span>주발</span><Seg label="주발" value={foot} onChange={setFoot} options={FOOT_OPTIONS.map((x) => ({ value: x as string, label: x }))} /></div>
      <div className="field"><span>등번호{jersey ? ` ${jersey}번` : ''}</span><NumberPicker players={players} value={jersey ?? undefined} onChange={setJersey} /></div>
      <p className="muted">능력치는 다음 화면에서 기존 선수들과 한 명씩 비교해 정합니다.</p>
    </Sheet>
  );
}
