// 안내 「음료 봉사」의 봉사표. 이번 달부터 석 달이 기본이고, 관리자는 그 자리에서 바로 고친다.
import { Button } from '@astryxdesign/core/Button';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Selector } from '@astryxdesign/core/Selector';
import { useState } from 'react';
import { AdminTag } from '../admin';
import { serializeRotation, write } from '../../lib/api';
import { upcomingRows, yearRows } from '../../lib/rotation';
import type { RotationRow } from '../../lib/types';
import ThemeRoot from '../ThemeRoot';
import { Loading, Seg, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';
import { changeRotation, dutyNameOptions, isCurrentMonth, yearOptions, type DutyKey } from './model';

const rowId = (r: RotationRow) => `${r.year}-${r.month}`;

function Duty() {
  const notify = useNotify();
  const { data } = useData();
  const admin = useAdmin();
  const [now] = useState(() => new Date());
  const [year, setYear] = useState(() => now.getFullYear());
  const [all, setAll] = useState(false);
  // 저장 중인 줄. 끝날 때까지 방금 고른 값으로 보여 주고 그 줄은 잠근다.
  const [pending, setPending] = useState<Record<string, RotationRow>>({});
  if (!data) return <Loading />;
  if (data.limited) return null;

  const save = async (r: RotationRow, key: DutyKey, value: string | boolean) => {
    const id = rowId(r);
    const next = changeRotation(pending[id] ?? r, key, value);
    setPending((p) => ({ ...p, [id]: next }));
    try { await write('writeRotation', serializeRotation(next)); notify.ok('저장했습니다'); }
    catch (e) { notify.error((e as Error).message); }
    finally { setPending((p) => { const rest = { ...p }; delete rest[id]; return rest; }); }
  };
  const names = data.players.map((p) => p.name).sort((a, b) => a.localeCompare(b, 'ko'));
  const rows = all ? yearRows(data.players, data.rotation, year, now) : upcomingRows(data.players, data.rotation, now);

  return (
    <div className="stack-sm">
      {admin && <p><AdminTag /> <span className="muted">당번과 완료 수정</span></p>}
      <ul className="rows">
        {rows.map((r) => {
          const id = rowId(r), shown = pending[id] ?? r, busy = id in pending;
          const month = `${r.year !== now.getFullYear() ? `${r.year}년 ` : ''}${r.month}월`;
          const pick = (k: 'p1' | 'p2') => (
            <Selector label={`${month} 당번 ${k === 'p1' ? 1 : 2}`} isLabelHidden isDisabled={busy} value={shown[k]}
              options={dutyNameOptions(names, shown[k]).filter(Boolean).map((n) => ({ value: n, label: n }))} onChange={(v: string) => save(r, k, v)} />
          );
          return (
            <li key={id} className="row">
              <b className="duty-month">{month}</b>
              {admin ? <span className="duty-pick">{pick('p1')}{pick('p2')}</span> : <span>{[shown.p1, shown.p2].filter(Boolean).join(', ')}</span>}
              <span className="row-end">{admin
                ? <CheckboxInput label="완료" value={shown.done} isDisabled={busy} onChange={(v) => save(r, 'done', v)} />
                : shown.done ? '완료' : isCurrentMonth(r, now) ? '이번 달' : ''}</span>
            </li>
          );
        })}
      </ul>
      <div className="bar">
        <Button label={all ? '가까운 달' : '1년 전체'} aria-expanded={all} onClick={() => setAll((v) => !v)} />
        {all && <Seg label="연도" value={year} onChange={setYear} options={yearOptions(year).map((y) => ({ value: y, label: String(y) }))} />}
      </div>
    </div>
  );
}

export default function DutyLive() {
  return <ThemeRoot><Duty /></ThemeRoot>;
}
