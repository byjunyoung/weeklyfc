// 피드백 등록. 보던 장면에 한 줄 남기거나, 메모를 붙여 넣어 여러 개를 한 번에 올린다. 글은 고치지 않는다.
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useMemo, useState } from 'react';
import { addScenes } from '../../lib/api';
import { BACK, BODY_MAX, MARKS, formatTime, momentOf, overLength, parseMemo, parseTime, scopeNote, splitBody, videoId, type Mark, type Scope } from '../../lib/scenes';
import { tagsIn } from '../../lib/mention';
import type { Match, Player } from '../../lib/types';
import { Seg, Sheet, useNotify } from '../ui';
import { useData } from '../useData';
import { Pick } from './MarkPick';
import TagArea from './TagArea';
import { TAG_HELP, useTagged } from './useTagged';
import ScopePick from './ScopePick';

type Mode = 'one' | 'memo';
const NONE: Player[] = [];
const MODE_KEY = 'wfc_feedback_mode';   // 메모로 올리는 사람이 매번 바꾸지 않게 기억한다
const lastMode = (): Mode => { try { return localStorage.getItem(MODE_KEY) === 'memo' ? 'memo' : 'one'; } catch { return 'one'; } };

const SCOPE_KEY = 'wfc_feedback_scope';   // 늘 같은 범위로 올리는 사람이 매번 고르지 않게. 나만 보기는 기억하지 않는다
const lastScope = (): Scope => { try { return localStorage.getItem(SCOPE_KEY) === 'only' ? 'only' : 'all'; } catch { return 'all'; } };

/** now: 등록을 누른 순간 영상이 있던 자리(초). length: 영상 길이(초), 모르면 0. */
export default function AddSheet({ open, match, now, length, onClose, onSaved }: { open: boolean; match: Match; now: number; length: number; onClose: () => void; onSaved: () => Promise<void> }) {
  const notify = useNotify();
  const hasVideo = !!videoId(match.video);
  const [picked, setPicked] = useState<Mode>('one');
  const mode: Mode = hasVideo ? picked : 'memo';
  const [mark, setMark] = useState<Mark>('');
  const [body, setBody] = useState('');
  const [time, setTime] = useState('');
  const [typed, setTyped] = useState(false);   // 시간을 손으로 고쳤는가
  const [kept, setKept] = useState(false);     // 쓰다 닫은 글이라 앞서 적은 시간을 지켰는가
  const [err, setErr] = useState('');
  const [memo, setMemo] = useState('');
  const [who, setWho] = useState<number[]>([]);
  const [scope, setScope] = useState<Scope>('all');
  const [busy, setBusy] = useState(false);
  const at = momentOf(now), here = at == null ? '' : formatTime(at);
  useEffect(() => {
    if (!open) return;
    const keep = !!time.trim() && (typed || !!body.trim());
    setPicked(lastMode()); setKept(keep); setErr(''); if (!body.trim() && !memo.trim()) setScope(lastScope());
    if (!keep) setTime(here);
  }, [open, now]);
  const pickScope = (v: Scope) => { setScope(v); try { if (v !== 'me') localStorage.setItem(SCOPE_KEY, v); } catch { /* 저장소가 막힌 브라우저 */ } };
  const pickMode = (v: Mode) => { setPicked(v); try { localStorage.setItem(MODE_KEY, v); } catch { /* 저장소가 막힌 브라우저 */ } };
  const players = useData().data?.players ?? NONE;
  const tagged = useTagged(body, setBody, who, setWho, players);
  // 메모는 줄마다 태그한 사람이 다를 수 있다. 아래에서 고른 사람은 모든 줄에 더한다. 공개 범위는 모든 줄이 같다.
  const hide = scope === 'me';
  const rows = useMemo(() => parseMemo(memo).map((r) => ({ ...r, scope, who: hide ? [] : [...new Set([...who, ...tagsIn(r.body, players).nums])] })), [memo, who, scope, players]);
  const mixed = !hide && rows.some((r) => r.who.length > who.length);
  const bare = scope === 'only' ? rows.filter((r) => !r.who.length).length : 0;   // 일부 공개인데 볼 사람이 없는 줄
  const count = mode === 'one' ? tagged.value.length : who.length;
  const nameOf = (n: number) => players.find((p) => p.num === n)?.name ?? '';
  const long = rows.filter((r) => overLength(r.start, length) || overLength(r.end, length)).length;
  const noTime = rows.filter((r) => r.start == null).length;
  const one = mode === 'one';
  const moved = kept && !!here && here !== time.trim();
  const save = async () => {
    const at = parseTime(time);
    if (one && at == null) { setErr('시간을 15:40처럼 적어 주세요'); return; }
    const long = one ? overLength(at, length) : '';
    if (long) { setErr(long); return; }
    const list = one ? [{ start: at, end: null, body: body.trim(), mark, scope, who: hide ? [] : tagged.value }] : rows;
    setBusy(true);
    try {
      await addScenes(match.id, list, who);
      if (one) { setBody(''); setMark(''); setTyped(false); } else setMemo('');
      setWho([]); onClose(); notify.ok(one ? '피드백을 등록했습니다' : `피드백 ${list.length}개를 등록했습니다`); await onSaved();
    } catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet title="피드백 등록" isOpen={open} onClose={onClose} locked={busy}
      footer={<Button label={scope === 'all' ? '전체 공개로 등록' : hide ? '나만 보기로 등록' : !one && mixed ? '태그한 선수에게 등록' : count ? `${count}명에게 등록` : '일부 공개로 등록'} variant="primary" size="lg" isDisabled={one ? !body.trim() || (scope === 'only' && !count) : !rows.length || long > 0 || bare > 0} isLoading={busy} onClick={save} />}>
      {hasVideo && <Seg label="등록 방법" fill value={mode} onChange={pickMode} options={[{ value: 'one', label: '한 장면' }, { value: 'memo', label: '메모 붙여 넣기' }]} />}
      {one ? (<>
        <Pick label="종류" words options={MARKS} value={mark} disabled={busy} onPick={setMark} />
        <TagArea match={match} players={players} label="내용" description={TAG_HELP} rows={3} htmlMaxLength={BODY_MAX} value={body} onChange={setBody} isDisabled={busy} placeholder="한 줄이면 됩니다" />
        <TextInput label="시간" size="lg" placeholder="15:40" value={time} onChange={(v) => { setTime(v); setTyped(true); setErr(''); }} isDisabled={busy}
          description={moved ? '앞서 적은 시간입니다.' : at == null ? '영상을 보다가 등록을 누르면 저절로 들어갑니다.' : `보던 곳의 ${BACK}초 전입니다.`} status={err ? { type: 'error', message: err } : undefined} />
        {moved && <div className="chips"><button type="button" className="chip" disabled={busy} onClick={() => { setTime(here); setTyped(false); setErr(''); }}>지금 장면 시간({here})으로 변경</button></div>}
      </>) : (
        <TagArea match={match} players={players} label="메모" status={long ? { type: 'error', message: `영상 길이(${formatTime(length)})를 넘는 시간이 ${long}개 있습니다. 메모에서 고쳐 주세요.` } : undefined} description={`시간으로 시작하는 줄마다 피드백이 하나씩 등록됩니다. ${TAG_HELP}`} rows={7} value={memo} onChange={setMemo} isDisabled={busy}
          placeholder={'03:12 왼쪽 돌파\n수비가 안쪽으로 몰려 바깥이 비었다\n15:40-16:05 뒷공간 놓침'} />
      )}
      <ScopePick match={match} scope={scope} onScope={pickScope} picked={who.length > 0} value={one ? tagged.value : who} onChange={one ? tagged.set : setWho} disabled={busy} each={!one} />
      {scope === 'only' && (one ? !count : bare > 0) && <p className="muted" role="status">{one || bare === rows.length ? '볼 선수를 한 명 이상 태그해 주세요.' : `태그가 없는 피드백이 ${bare}개 있습니다. 메모에 @이름을 쓰거나 위에서 골라 주세요.`}</p>}
      {!one && rows.length > 0 && (
        <div className="stack-sm">
          <h3>등록할 피드백 {rows.length}개</h3>
          {noTime > 0 && <p className="err">시간을 못 읽은 줄이 {noTime}개 있습니다. 필요 없으면 메모에서 지우고, 필요하면 등록한 뒤 시간을 넣어 주세요.</p>}
          <ol className="rows">
            {rows.map((r, i) => {
              const { title, text } = splitBody(r.body);
              return (
                <li key={i} className="row sc-row">
                  <span className="sc-time">{r.start == null ? '시간 없음' : <>{formatTime(r.start)}{r.end != null && <><br />-{formatTime(r.end)}</>}</>}</span>
                  <span className="sc-title">{title}{text && <span className="muted sc-text"><br />{text}</span>}{mixed && <span className="muted"><br />{r.who.length > 0 && scopeNote({ scope, who: r.who.map((n) => ({ name: nameOf(n) })) }) || '태그 없음'}</span>}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Sheet>
  );
}
