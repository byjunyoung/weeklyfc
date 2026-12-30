// 선수 편집(관리자). 기본 정보·운영 정보·연결된 계정, 접어 둔 능력치 직접 고치기.
import { Button } from '@astryxdesign/core/Button';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { Selector } from '@astryxdesign/core/Selector';
import { Switch } from '@astryxdesign/core/Switch';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { adminMembers, adminMembership, adminMove, adminRelease, serializePlayer, setMembership, write, type MemberRow } from '../../lib/api';
import { maskEmail } from '../../lib/auth';
import { seoulToday } from '../../lib/html';
import { addMonth } from '../../lib/scenes';
import { FOOT_OPTIONS } from '../../lib/card';
import { STAT_KO } from '../../lib/stats';
import { STAT_KEYS, type Player } from '../../lib/types';
import { href } from '../../lib/url';
import JerseyModal from '../JerseyModal';
import { POS_OPTIONS } from '../squad/model';
import { Seg, Sheet, useConfirm, useNotify } from '../ui';
import { playerFormDefaults, playerFromForm, type PlayerFormValues } from './model';

/** full = 전화번호·메모까지 채워 받은 선수. 열려 있는 동안 바뀌지 않는다. */
export default function EditSheet({ full, onClose, players, isMine }: { full: Player | null; onClose: () => void; players: Player[]; isMine: boolean }) {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const [v, setV] = useState<PlayerFormValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [jerseyOpen, setJerseyOpen] = useState(false);
  const [members, setMembers] = useState<MemberRow[] | null>(null);
  const [pass, setPass] = useState<{ until: string; canWrite: boolean } | null>(null);   // 멤버십. null = 아직 못 읽음
  const [passWas, setPassWas] = useState('');
  const [moveTo, setMoveTo] = useState<string | null>(null);
  useEffect(() => {
    if (!full) return;
    setV(playerFormDefaults(full.num, full)); setMoveTo(null); setMembers(null); setPass(null);
    let live = true;
    adminMembership(full.num).then((r) => { if (live) { const x = { until: r.until ?? '', canWrite: r.canWrite }; setPass(x); setPassWas(JSON.stringify(x)); } }).catch(() => {});
    adminMembers().then(setMembers).catch(() => {});
    return () => { live = false; };
  }, [full]);

  const num = full?.num ?? 0;
  const jersey = players.find((p) => p.num === num)?.jersey ?? num;
  const member = members?.find((r) => r.num === num) ?? null;
  const set = <K extends keyof PlayerFormValues>(k: K, x: PlayerFormValues[K]) => setV((o) => (o ? { ...o, [k]: x } : o));
  const fail = (e: unknown) => notify.error((e as Error).message);

  const save = async () => {
    if (!full || !v) return;
    if (!v.name.trim()) { notify.error('이름을 넣어 주세요'); return; }
    setSaving(true);
    try {
      // 서버는 줄을 통째로 덮어쓴다. 폼에 없는 값(아바타·조끼)은 지금 값을 그대로 옮겨 싣는다.
      await write('writePlayer', serializePlayer(playerFromForm({ ...v, num, jersey, vest: full.vest }, full.avatar ?? '')));
      if (pass && JSON.stringify(pass) !== passWas) await setMembership(num, pass.until || null, pass.canWrite);
      notify.ok('저장했습니다'); onClose();
    } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const reload = () => adminMembers().then(setMembers);
  const move = async () => {
    try { await adminMove(num, Number(moveTo)); await reload(); setMoveTo(null); notify.ok('계정을 옮겼습니다'); } catch (e) { fail(e); }
  };
  const release = async () => { try { await adminRelease(num); await reload(); notify.ok('연결을 풀었습니다'); } catch (e) { fail(e); } };
  const del = async () => { try { await write('deletePlayer', { num }); location.href = href('/squad/'); } catch (e) { fail(e); } };
  const nameOf = (n: string | null) => players.find((p) => String(p.num) === n)?.name ?? '';
  const free = players.filter((p) => !(members ?? []).some((m) => m.num === p.num)).sort((a, b) => a.name.localeCompare(b.name, 'ko'));

  return (
    <>
      <Sheet title="선수 편집" isOpen={!!full} onClose={onClose} locked={saving} footer={<>
        <Button label="선수 삭제" variant="ghost" size="lg" isDisabled={saving}
          onClick={() => confirm({ title: `${full?.name ?? ''} 선수를 지울까요?`, description: '명단에서 사라지고 되돌릴 수 없습니다.', action: '삭제', danger: true, run: del })} />
        <Button label="저장" variant="primary" size="lg" isLoading={saving} onClick={save} />
      </>}>
        {v && (
          <>
            <TextInput label="이름" size="lg" value={v.name} onChange={(x) => set('name', x)} />
            <div className="field"><span>포지션</span><Seg label="포지션" value={v.pos} onChange={(x) => set('pos', x)} options={POS_OPTIONS} /></div>
            <div className="two">
              <TextInput label="세부 포지션" size="lg" placeholder="예: WB, CM" value={v.detail} onChange={(x) => set('detail', x)} />
              <Selector label="주발" size="lg" placeholder="미정" hasClear value={v.foot || null} onChange={(x) => set('foot', x ?? '')}
                options={[...new Set([...FOOT_OPTIONS, ...(v.foot ? [v.foot] : [])])]} />
            </div>
            <div className="inline-cta"><p>등번호 <b>{jersey}번</b></p><Button label="등번호 바꾸기" onClick={() => setJerseyOpen(true)} /></div>
            <div className="two">
              <NumberInput label="봉사 순번" description="비우면 제외" size="lg" min={1} isIntegerOnly hasClear value={v.rot} onChange={(x: number | null) => set('rot', x)} />
              <TextInput label="전화" description="팀원에게만 보임" size="lg" type="tel" value={v.phone} onChange={(x) => set('phone', x)} />
            </div>
            <TextInput label="메모" description="관리자만 보임" size="lg" value={v.note} onChange={(x) => set('note', x)} />
            {pass && (
              <>
                <div className="with-btn">
                  <label className="field"><span>멤버십 기한</span>
                    <input type="date" value={pass.until} onChange={(e) => setPass({ ...pass, until: e.target.value })} /></label>
                  <Button label="1개월 더하기" size="lg" onClick={() => setPass({ ...pass, until: addMonth(pass.until, seoulToday()) })} />
                </div>
                <p className="muted">이 날까지 경기 장면을 볼 수 있습니다. 비우면 회원이 아닙니다.</p>
                <Switch label="장면 올리기 허락" labelPosition="start" labelSpacing="spread" width="100%" value={pass.canWrite} onChange={(x) => setPass({ ...pass, canWrite: x })} />
              </>
            )}
            {members && (
              <div className="field">
                <span>연결된 계정</span>
                {member ? (
                  <>
                    <div className="inline-cta"><p>{maskEmail(member.email)}</p>
                      <Button label="연결 풀기" onClick={() => confirm({ title: '계정 연결을 풀까요?', description: '남긴 기록은 이 선수 이름에 그대로 남습니다.', action: '풀기', run: release })} /></div>
                    <div className="with-btn">
                      <Selector label="옮길 선수" isLabelHidden size="lg" placeholder="다른 선수로 옮기기" value={moveTo} onChange={(x: string | null) => setMoveTo(x)} hasClear
                        options={free.map((p) => ({ value: String(p.num), label: p.name }))} />
                      <Button label="옮기기" size="lg" isDisabled={!moveTo}
                        onClick={() => confirm({ title: `계정을 ${nameOf(moveTo)} 선수로 옮길까요?`, description: '이 계정이 남긴 판정도 따라갑니다.', action: '옮기기', run: move })} />
                    </div>
                  </>
                ) : <p className="muted">없음. 본인이 로그인해 이름을 고르면 연결됩니다.</p>}
              </div>
            )}
            <Collapsible trigger="능력치 직접 고치기" defaultIsOpen={false}>
              <p className="muted">평소에는 배치 대결과 티어 대결로 정합니다. 잘못 들어간 숫자를 바로잡을 때만 쓰세요.</p>
              <div className="two">
                {STAT_KEYS.map((k) => <NumberInput key={k} label={STAT_KO[k]} size="lg" min={0} max={99} isIntegerOnly value={v[k]} onChange={(x: number | null) => { if (x != null) set(k, x); }} />)}
              </div>
            </Collapsible>
          </>
        )}
      </Sheet>
      {/* 관리자는 그 선수의 등번호를 티어 조건 없이 정한다. 내 선수면 서버가 본인으로 보므로 티어 규칙을 따른다. */}
      <JerseyModal open={jerseyOpen} onClose={() => setJerseyOpen(false)} players={players} num={num} admin={!isMine} />
      {confirmEl}
    </>
  );
}
