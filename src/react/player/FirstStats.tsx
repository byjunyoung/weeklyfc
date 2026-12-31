// 처음 능력치 — 본인이 한 번 직접 정한다(2026-12-31). 팀 평균에서 시작해 움직인다. 그다음은 티어 대결로만 바뀐다.
import { Button } from '@astryxdesign/core/Button';
import { Slider } from '@astryxdesign/core/Slider';
import { useState } from 'react';
import { setFirstStats } from '../../lib/api';
import { ovr, STAT_KO } from '../../lib/stats';
import { STAT_KEYS, type Player, type StatKey } from '../../lib/types';
import { useNotify } from '../ui';

export default function FirstStats({ players }: { players: Player[] }) {
  const notify = useNotify();
  const [avg] = useState(() => {
    const on = players.filter((p) => ovr(p) > 0);
    return Object.fromEntries(STAT_KEYS.map((k) => [k, on.length ? Math.round(on.reduce((n, p) => n + p[k], 0) / on.length) : 70])) as Record<StatKey, number>;
  });
  const [v, setV] = useState(avg);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await setFirstStats(v); notify.ok('능력치를 저장했습니다'); } catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <>
      <p className="muted">내 처음 능력치를 직접 정합니다. 시작 값은 팀 평균이고, 저장한 뒤에는 티어 대결로만 바뀝니다.</p>
      {STAT_KEYS.map((k) => <Slider key={k} label={STAT_KO[k]} min={1} max={99} value={v[k]} onChange={(x: number) => setV((o) => ({ ...o, [k]: x }))} valueDisplay="text" width="100%" isDisabled={busy} />)}
      <p>종합 <b>{ovr({ ...v } as Player)}</b></p>
      <Button label="능력치 저장" variant="primary" size="lg" isLoading={busy} onClick={save} />
    </>
  );
}
