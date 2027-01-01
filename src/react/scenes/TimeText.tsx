// 글 속의 시간을 누르면 영상이 그 시간부터 재생되고, 태그한 이름(@이름)은 굵게 보인다. 글자는 원문 그대로.
import { tagParts } from '../../lib/mention';
import { timeParts } from '../../lib/scenes';

type Who = { num: number; name: string }[];
const Tags = ({ text, who }: { text: string; who?: Who }) => <>{who?.length ? tagParts(text, who).map((p, i) => (p.tag ? <b key={i}>{p.text}</b> : p.text)) : text}</>;

/** who: 이 피드백을 받은 사람. */
export default function TimeText({ text, onTime, who }: { text: string; who?: Who; onTime?: (at: number) => void }) {
  if (!onTime) return <Tags text={text} who={who} />;
  return <>{timeParts(text).map((p, i) => (p.at == null ? <Tags key={i} text={p.text} who={who} /> : <button key={i} type="button" className="sc-jump" aria-label={`${p.text}부터 재생`} onClick={() => onTime(p.at!)}>{p.text}</button>))}</>;
}
