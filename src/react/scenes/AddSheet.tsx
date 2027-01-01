// 피드백 등록. 보던 장면에 한 줄 남기거나, 메모를 붙여 넣어 여러 개를 한 번에 올린다. 글은 고치지 않는다.
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useMemo, useState } from 'react';
import { addScenes } from '../../lib/api';
import { BACK, BODY_MAX, MARKS, formatTime, momentOf, overLength, parseMemo, parseTime, splitBody, videoId, type Mark } from '../../lib/scenes';
import { tagsIn } from '../../lib/mention';
import type { Match, Player } from '../../lib/types';
import { Seg, Sheet, useNotify } from '../ui';
import { useData } from '../useData';
import { Pick } from './MarkPick';
import TagArea from './TagArea';
import { TAG_HELP, useTagged } from './useTagged';
import WhoPick from './WhoPick';

type Mode = 'one' | 'memo';
const NONE: Player[] = [];
const MODE_KEY = 'wfc_feedback_mode';   // 메모로 올리는 사람이 매번 바꾸지 않게 기억한다
const lastMode = (): Mode => { try { return localStorage.getItem(MODE_KEY) === 'memo' ? 'memo' : 'one'; } catch { return 'one'; } };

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
  const [busy, setBusy] = useState(false);
  const at = momentOf(now), here = at == null ? '' : formatTime(at);
  useEffect(() => {
    if (!open) return;
    const keep = !!time.trim() && (typed || !!body.trim());
    setPicked(lastMode()); setKept(keep); setErr('');
    if (!keep) setTime(here);
  }, [open, now]);
  const pickMode = (v: Mode) => { setPicked(v); try { localStorage.setItem(MODE_KEY, v); } catch { /* 저장소가 막힌 브라우저 */ } };
  const players = useData().data?.players ?? NONE;
  const tagged = useTagged(body, setBody, who, setWho, players);
  // 메모는 줄마다 태그한 사람이 다를 수 있다. 아래에서 고른 사람은 모든 줄에 더한다.
  const rows = useMemo(() => parseMemo(memo).map((r) => ({ ...r, who: [...new Set([...who, ...tagsIn(r.body, players).nums])] })), [memo, who, players]);
  const mixed = rows.some((r) => r.who.length > who.length);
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
    const list = one ? [{ start: at, end: null, body: body.trim(), mark, who: tagged.value }] : rows;
    setBusy(true);
    try {
      await addScenes(match.id, list, who);
      if (one) { setBody(''); setMark(''); setTyped(false); } else setMemo('');
      setWho([]); onClose(); notify.ok(one ? '피드백을 등록했습니다' : `피드백 ${list.length}개를 등록했습니다`); await onSaved();
    } catch (e) { notify.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <Sheet title="피드백 등록" isOpen={open} onClose={onClose} locked={busy}
      footer={<Button label={!one && mixed ? `피드백 ${rows.length}개 등록` : (one ? tagged.value : who).length ? `${(one ? tagged.value : who).length}명에게 등록` : '전체 공개로 등록'} variant="primary" size="lg" isDisabled={one ? !body.trim() : !rows.length || long > 0} isLoading={busy} onClick={save} />}>
      {hasVideo && <Seg label="등록 방법" fill value={mode} onChange={pickMode} options={[{ value: 'one', label: '한 장면' }, { value: 'memo', label: '메모 붙여 넣기' }]} />}
      {one ? (<>
        <Pick label="종류" words options={MARKS} value={mark} disabled={busy} onPick={setMark} />
        <TagArea match={match} players={players} label="내용" description={TAG_HELP} rows={3} htmlMaxLength={BODY_MAX} value={body} onChange={setBody} isDisabled={busy} placeholder="한 줄이면 됩니다" />
        <TextInput label="시간" size="lg" placeholder="15:40" value={time} onChange={(v) => { setTime(v); setTyped(true); setErr(''); }} isDisabled={busy}
          description={moved ? '앞서 적은 시간입니다.' : at == null ? '영상을 보다가 등록을 누르면 저절로 들어갑니다.' : `보던 곳의 ${BACK}초 전입니다.`} status={err ? { type: 'error', message: err } : undefined} />
        {moved && <div className="chips"><button type="button" className="chip" disabled={busy} onClick={() => { setTime(here); setTyped(false); setErr(''); }}>지금 장면 시간({here})으로 변경</button></div>}
      </>) : (
        <TagArea match={match} players={players} label="메모" status={long ? { type: 'error', message: `영상 길이(${formatTime(length)})를 넘는 시간이 ${long}개 있습니다. 메모에서 고쳐 주세요.` } : undefined} description="시간으로 시작하는 줄마다 피드백이 하나씩 등록됩니다. @이름을 쓰면 그 피드백은 그 선수에게만 공개됩니다." rows={7} value={memo} onChange={setMemo} isDisabled={busy}
          placeholder={'03:12 왼쪽 돌파\n수비가 안쪽으로 몰려 바깥이 비었다\n15:40-16:05 뒷공간 놓침'} />
      )}
      <WhoPick match={match} value={one ? tagged.value : who} onChange={one ? tagged.set : setWho} disabled={busy} each={!one} />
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
                  <span className="sc-title">{title}{text && <span className="muted sc-text"><br />{text}</span>}{mixed && <span className="muted"><br />{r.who.length ? `${r.who.map(nameOf).join(', ')}에게만` : '전체 공개'}</span>}</span>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </Sheet>
  );
}
