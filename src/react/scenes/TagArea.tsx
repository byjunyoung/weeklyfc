// @이름으로 받는 사람을 고르는 입력칸. 이름 단추는 입력칸 바로 아래에 놓아 폰 자판에 가리지 않는다.
import { TextArea, type TextAreaProps } from '@astryxdesign/core/TextArea';
import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { suggest, tagsIn, typingTag } from '../../lib/mention';
import { playedIn } from '../../lib/scenes';
import type { Match, Player } from '../../lib/types';

export default function TagArea({ match, players, value, onChange, htmlMaxLength, ...rest }: Omit<TextAreaProps, 'onChange' | 'ref'> & { match: Match; players: Player[]; onChange: (v: string) => void }) {
  const input = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(-1);
  const [at, setAt] = useState(0);
  const [shut, setShut] = useState(-1);   // Esc 로 닫은 태그의 자리
  const typing = caret < 0 || rest.isDisabled ? null : typingTag(value, caret);
  const list = typing && typing.from !== shut && !players.some((p) => p.name === typing.q) ? suggest(typing.q, players, playedIn(match)) : [];
  const on = Math.min(at, list.length - 1);
  const unknown = list.length ? [] : tagsIn(value, players).unknown;
  const pick = (p: Player) => {
    if (!typing) return;
    const head = `${value.slice(0, typing.from)}@${p.name} `, next = head + value.slice(caret).replace(/^ /, '');
    if (htmlMaxLength && next.length > htmlMaxLength) return;
    onChange(next); setCaret(head.length); setAt(0);
    requestAnimationFrame(() => { input.current?.focus(); input.current?.setSelectionRange(head.length, head.length); });
  };
  const onKey = (e: KeyboardEvent) => {
    if (!list.length || e.nativeEvent.isComposing || e.target !== input.current) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setAt((on + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
    else if (e.key === 'Enter' || e.key === 'Tab') pick(list[on]);
    else if (e.key === 'Escape') setShut(typing!.from);
    else return;
    e.preventDefault(); e.stopPropagation();
  };
  const onSelect = (e: SyntheticEvent) => { if (e.target === input.current) setCaret(input.current!.selectionStart); };
  return (
    <div className="stack-sm" onKeyDownCapture={onKey} onSelect={onSelect}>
      <TextArea {...rest} ref={input} value={value} htmlMaxLength={htmlMaxLength} onChange={(v, e) => { onChange(v); setCaret(e.target.selectionStart); setAt(0); setShut(-1); }} />
      {list.length > 0 && <div className="chips" role="group" aria-label="태그할 선수">
        {list.map((p, i) => <button key={p.num} type="button" className={i === on ? 'chip is-next' : 'chip'} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>@{p.name}</button>)}
      </div>}
      {unknown.length > 0 && <p className="err" role="status">{unknown.join(', ')}: 누구인지 알 수 없어 태그되지 않습니다. 성까지 적어 주세요.</p>}
    </div>
  );
}
