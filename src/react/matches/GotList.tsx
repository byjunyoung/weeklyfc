// 받은 피드백 줄. 경기 화면의 피드백 재생목록과 같은 모양이다. 누르면 그 경기 영상이 그 장면부터 재생된다. 전체 목록(경기 화면)과 내 선수가 같이 쓴다.
import { Badge } from '@astryxdesign/core/Badge';
import type { GotScene } from '../../lib/api';
import { matchLabel } from '../../lib/matches';
import { formatTime, splitBody } from '../../lib/scenes';
import { href } from '../../lib/url';
import { MarkFace } from '../scenes/MarkPick';

export default function GotList({ list, year, dated = true }: { list: GotScene[]; year: number; dated?: boolean }) {
  return (
    <ol className="pl-list">
      {list.map((s, i) => (
        <li key={s.id} className="pl-item"><a className="pl-row" href={href(`/matches/scenes/?id=${s.match}&s=${s.id}`)}>
          <span className="pl-no" aria-hidden="true">{i + 1}</span>
          <span className="pl-time">{s.start == null ? '시간 없음' : formatTime(s.start)}</span>
          <span className="pl-main">
            <span className="pl-title">{splitBody(s.body).title}</span>
            <span className="sc-meta">{[dated && matchLabel(s.date, year), s.by].filter(Boolean).join(' · ')}{s.mark && <> · <MarkFace mark={s.mark} /></>}{s.fresh && <> <Badge variant="info" label="NEW" /></>}</span>
          </span>
        </a></li>
      ))}
    </ol>
  );
}
