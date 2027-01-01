// 피드백 평가. 적을 때는 이모지와 설명을 같이, 볼 때는 이모지만 두고 커서를 대면 설명이 뜬다. 등록 창, 목록, 거르기, 메뉴가 모두 이것을 쓴다.
import { Tooltip } from '@astryxdesign/core/Tooltip';
import type { Mark } from '../../lib/scenes';

type Set = Exclude<Mark, ''>;
// 앞의 둘은 저장을 처음 만든 값 그대로 둔다(서버가 이 네 값만 받는다).
export const FACE: Record<Set, string> = { '잘한 점': '👍', '아쉬운 점': '👎', '질문': '🤔', '참고': '💡' };
export const SAY: Record<Set, string> = { '잘한 점': '잘한 장면', '아쉬운 점': '아쉬운 장면', '질문': '질문', '참고': '참고 장면' };

/** 글줄 안의 이모지 하나. 폰에서는 누르면 설명이 뜬다. */
export function MarkFace({ mark }: { mark: Set }) {
  return <Tooltip content={SAY[mark]} hasHoverIndication={false}><span role="img" aria-label={SAY[mark]}>{FACE[mark]}</span></Tooltip>;
}

/** 하나만 켜지고 다시 누르면 꺼지는 칩 줄. words = 설명을 버튼에 같이 적는다. */
export function Pick({ label, options, value, onPick, disabled = false, words = false }: { label: string; options: readonly Set[]; value: string; onPick: (v: Mark) => void; disabled?: boolean; words?: boolean }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => {
        const chip = <button key={o} type="button" className="chip" aria-pressed={value === o} disabled={disabled} aria-label={SAY[o]} onClick={() => onPick(value === o ? '' : o)}><span aria-hidden="true">{FACE[o]}</span>{words && SAY[o]}</button>;
        return words ? chip : <Tooltip key={o} content={SAY[o]}>{chip}</Tooltip>;
      })}
    </div>
  );
}
