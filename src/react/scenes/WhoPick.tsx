// 누구에게 보일지 고르기. 그 경기에 뛴 사람을 먼저 보이고, 나머지는 펼쳐서 고른다.
import { useState } from 'react';
import { playedIn } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { useData } from '../useData';

export default function WhoPick({ match, value, onChange, disabled = false, each = false }: { match: Match; value: number[]; onChange: (v: number[]) => void; disabled?: boolean; each?: boolean }) {
  const { data } = useData();
  const [all, setAll] = useState(false);
  const played = playedIn(match);
  const players = [...(data?.players ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const first = players.filter((p) => played.has(p.num) || value.includes(p.num));
  const open = all || !players.some((p) => played.has(p.num));
  return (
    <div className="field">
      <span>공개 대상</span>
      <p className="muted">{each ? '선택하면 모든 피드백에 적용됩니다. 선택도 태그도 없는 피드백은 로그인한 팀원 전체에게 공개됩니다.' : '선택하지 않으면 로그인한 팀원 전체에게 공개됩니다.'}</p>
      <div className="chips" role="group" aria-label="공개 대상">
        {(open ? players : first).map((p) => (
          <button key={p.num} type="button" className="chip" aria-pressed={value.includes(p.num)} disabled={disabled}
            onClick={() => onChange(value.includes(p.num) ? value.filter((n) => n !== p.num) : [...value, p.num])}>{p.name}</button>
        ))}
        {!open && <button type="button" className="chip chip-more" onClick={() => setAll(true)}>불참 선수 더 보기</button>}
      </div>
      {value.length > 0 && <p className="muted">내용은 선택한 사람, 등록한 사람, 관리자에게만 공개됩니다. 누가 누구에게 남겼는지는 팀원 모두에게 보입니다.</p>}
    </div>
  );
}
