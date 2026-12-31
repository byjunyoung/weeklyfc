// 경기 목록 한 칸 — 유튜브 썸네일과 날짜. 누르면 경기 화면으로 간다. fresh 는 내가 아직 안 읽은 받은 피드백 수.
import { Badge } from '@astryxdesign/core/Badge';
import { useState } from 'react';
import * as M from '../../lib/matches';
import { videoId } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { href } from '../../lib/url';

export const RESULT_BADGE = { W: 'success', D: 'neutral', L: 'error' } as const;

/** 썸네일. 영상이 없거나 그림을 못 받으면(카톡 인앱) 뒤에 깔린 기본 이미지가 보인다. */
export function Thumb({ url }: { url: string }) {
  const vid = videoId(url);
  const [bad, setBad] = useState(false);
  const at = (size: string) => `https://i.ytimg.com/vi/${vid}/${size}.jpg`;
  return (
    <span className="thumb">
      <svg viewBox="0 0 320 180" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        <g fill="none" stroke="currentColor" strokeWidth="1.5" opacity=".35">
          <path d="M16 14h288v152H16zM160 14v152M16 54h34v72H16M304 54h-34v72h34" /><circle cx="160" cy="90" r="28" />
        </g>
        <text x="160" y="96" textAnchor="middle" fontSize="17" fontWeight="700" fill="currentColor">WEEKLY FC</text>
      </svg>
      {vid && !bad && <img src={at('hqdefault')} srcSet={`${at('hqdefault')} 480w, ${at('sddefault')} 640w`} sizes="(max-width: 640px) 100vw, 360px" alt="" loading="lazy" decoding="async" onError={() => setBad(true)} />}
    </span>
  );
}

export function MatchItem({ m, year, note, fresh = 0 }: { m: Match; year: number; note: string; fresh?: number }) {
  const res = M.resultOf(m);
  const people = M.peopleOf(m);
  const meta = [m.opponent ? (res ? `${m.scoreUs} : ${m.scoreThem}` : '결과 입력 전') : '자체전', people > 0 && `${people}명`, !M.isVideoUrl(m.video) && '영상 없음', note].filter(Boolean).join(' · ');
  return (
    <a className="match-item" href={href(`/matches/scenes/?id=${m.id}`)}>
      <Thumb url={m.video} />
      <span className="panel-head"><b>{M.matchLabel(m.date, year)}{m.opponent ? ` ${m.opponent}전` : ''}</b>{res && <Badge variant={RESULT_BADGE[res]} label={M.RESULT_KO[res]} />}{fresh > 0 && <Badge variant="info" label="NEW" />}</span>
      <span className="muted">{meta}</span>
    </a>
  );
}
