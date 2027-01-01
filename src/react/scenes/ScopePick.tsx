// 공개 범위와 태그. 범위는 고른 대로만 가고 태그해도 바뀌지 않는다(2027-01-02 사용자 결정).
import { useState } from 'react';
import { playedIn, type Scope } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { Seg } from '../ui';
import { useData } from '../useData';

const SAY: Record<Scope, string> = {
  all: '로그인한 팀원 모두가 봅니다.',
  only: '태그한 선수, 등록한 사람, 관리자만 봅니다.',
  me: '등록한 사람만 봅니다. 관리자에게도 보이지 않고, 태그해도 알림이 가지 않습니다.',
};

/** picked: 글의 @가 아니라 아래에서 고른 선수가 있는가. each: 메모처럼 여러 개를 한 번에 등록하는가. */
export default function ScopePick({ match, scope, onScope, value, onChange, picked, canHide = true, disabled = false, each = false }: {
  match: Match; scope: Scope; onScope: (v: Scope) => void; value: number[]; onChange: (v: number[]) => void; picked: boolean; canHide?: boolean; disabled?: boolean; each?: boolean;
}) {
  const { data } = useData();
  const [all, setAll] = useState(false);
  const played = playedIn(match);
  const players = [...(data?.players ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const first = players.filter((p) => played.has(p.num) || value.includes(p.num));
  const open = all || !players.some((p) => played.has(p.num));
  const options = [{ value: 'all', label: '전체 공개' }, { value: 'only', label: '일부 공개' }, { value: 'me', label: '나만 보기' }] as const;
  return (<>
    <div className="field">
      <span>공개 범위</span>
      <Seg<Scope> label="공개 범위" fill value={scope} onChange={(v) => { if (!disabled) onScope(v); }} options={canHide ? options : options.slice(0, 2)} />
      <p className="muted">{SAY[scope]}{scope !== 'all' && ' 피드백을 남긴 사실은 팀원 모두에게 보입니다.'}</p>
    </div>
    {(scope === 'only' || (scope === 'all' && picked)) && <div className="field">
      <span>태그</span>
      {each && <p className="muted">여기서 고른 선수는 모든 피드백에 태그됩니다.</p>}
      <div className="chips" role="group" aria-label="태그">
        {(open ? players : first).map((p) => (
          <button key={p.num} type="button" className="chip" aria-pressed={value.includes(p.num)} disabled={disabled}
            onClick={() => onChange(value.includes(p.num) ? value.filter((n) => n !== p.num) : [...value, p.num])}>{p.name}</button>
        ))}
        {!open && <button type="button" className="chip chip-more" onClick={() => setAll(true)}>불참 선수 더 보기</button>}
      </div>
    </div>}
  </>);
}
