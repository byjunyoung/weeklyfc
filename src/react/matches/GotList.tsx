// 받은 피드백 줄. 누르면 그 경기 영상이 그 장면부터 재생된다. 전체 목록(경기 화면)과 내 선수가 같이 쓴다.
import { Badge } from '@astryxdesign/core/Badge';
import type { GotScene } from '../../lib/api';
import { matchLabel } from '../../lib/matches';
import { formatTime } from '../../lib/scenes';
import { href } from '../../lib/url';
import { MarkFace } from '../scenes/MarkPick';

export default function GotList({ list, year, dated = true }: { list: GotScene[]; year: number; dated?: boolean }) {
  return (
    <ul className="rows">
      {list.map((s) => (
        <li key={s.id}><a className="row sc-item note-row" href={href(`/matches/scenes/?id=${s.match}&s=${s.id}`)}>
          <span className="note-text">{s.body}</span>
          <span className="sc-meta">{[dated && matchLabel(s.date, year), s.start == null ? '시간 없음' : formatTime(s.start), s.by].filter(Boolean).join(' · ')}{s.mark && <> · <MarkFace mark={s.mark} /></>}{s.fresh && <> <Badge variant="info" label="NEW" /></>}</span>
        </a></li>
      ))}
    </ul>
  );
}
