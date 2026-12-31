// 글 속의 시간을 누르면 영상이 그 시간부터 재생된다. 글자는 원문 그대로.
import { timeParts } from '../../lib/scenes';

export default function TimeText({ text, onTime }: { text: string; onTime?: (at: number) => void }) {
  if (!onTime) return <>{text}</>;
  return <>{timeParts(text).map((p, i) => (p.at == null ? p.text : <button key={i} type="button" className="sc-jump" aria-label={`${p.text}부터 재생`} onClick={() => onTime(p.at!)}>{p.text}</button>))}</>;
}
