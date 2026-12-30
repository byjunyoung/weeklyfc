// 장면 보기(2026-12-30) — 위에 영상, 아래에 그 장면의 설명. 주소는 /matches/scenes/?id=경기번호.
// 볼 수 있는지는 서버가 정한다. 여기로 온 것은 전부 보여도 되는 것이다.
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchMatchScenes, updateScene, type MatchScenes } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { detectInApp, escapeUrl } from '../../lib/inapp';
import * as M from '../../lib/matches';
import { BANK } from '../../lib/rules';
import { MARKS, TAGS, clipOf, formatTime, splitBody, videoId, watchUrl, type Mark, type Scene, type Tag } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { Loading, useNotify } from '../ui';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import AddSheet from './AddSheet';
import SceneSheet from './SceneSheet';
import { useClip } from './useClip';

function Locked({ login, total }: { login: boolean; total: number }) {
  const notify = useNotify();
  const copy = async () => {
    try { await navigator.clipboard.writeText(BANK.number); notify.ok('계좌 번호를 복사했습니다'); } catch { notify.error('복사하지 못했습니다. 길게 눌러 복사해 주세요'); }
  };
  return (
    <section className="panel">
      <h2>멤버십 회원만 볼 수 있습니다</h2>
      <p>{total > 0 ? `이 경기에는 장면 설명이 ${total}개 있습니다.` : '이 경기에는 아직 장면이 없습니다.'}</p>
      {login ? (
        <>
          <p>아래 계좌로 입금하고 {BANK.contact}에게 알려 주세요. 확인되면 바로 열립니다. 금액은 {BANK.contact}에게 물어봐 주세요.</p>
          <div className="inline-cta"><p>{BANK.name}<br /><b>{BANK.number}</b> {BANK.holder}</p><Button label="복사" onClick={copy} /></div>
        </>
      ) : (
        <><p>이미 회원이면 로그인해 주세요.</p><div className="bar"><Button label="로그인" variant="primary" size="lg" onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} /></div></>
      )}
    </section>
  );
}

/** 하나만 켜지고 다시 누르면 꺼지는 칩 줄. */
function Pick<T extends string>({ label, options, value, onPick, disabled = false }: { label: string; options: readonly T[]; value: string; onPick: (v: T | '') => void; disabled?: boolean }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => <button key={o} type="button" className="chip" aria-pressed={value === o} disabled={disabled} onClick={() => onPick(value === o ? '' : o)}>{o}</button>)}
    </div>
  );
}

function Viewer({ m, res, reload }: { m: Match; res: MatchScenes; reload: () => Promise<void> }) {
  const notify = useNotify();
  const vid = videoId(m.video);
  const [tag, setTag] = useState<Tag>('');
  const [mark, setMark] = useState<Mark>('');
  const list = useMemo(() => res.scenes.filter((s) => (!tag || s.tag === tag) && (!mark || s.mark === mark)), [res, tag, mark]);
  const [id, setId] = useState<number | null>(() => (res.scenes.find((s) => s.start != null) ?? res.scenes[0]).id);
  const cur: Scene = res.scenes.find((s) => s.id === id) ?? res.scenes[0];
  const at = list.findIndex((s) => s.id === cur.id);
  const [slow, setSlow] = useState(false);
  const [chain, setChain] = useState(false);
  const [edit, setEdit] = useState<Scene | null>(null);
  const [saving, setSaving] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const now = useRef<HTMLElement>(null);
  // 크게 보기 — 화면을 다 덮고, 폰을 세로로 들고 있으면 눕혀서 채운다. 재생기는 옮기지 않아 끊기지 않는다.
  const [big, setBig] = useState(false);
  const openBig = () => { setBig(true); document.documentElement.requestFullscreen?.().catch(() => {}); };   // 아이폰은 전체 화면이 없어 덮기만 한다
  const closeBig = () => { setBig(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  useEffect(() => {
    if (!big) return;
    const onFs = () => { if (!document.fullscreenElement) setBig(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setBig(false); };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey); document.documentElement.style.overflow = ''; };
  }, [big]);
  // 폰을 가로로 돌리면 저절로 크게, 세로로 되돌리면 원래대로.
  useEffect(() => {
    const q = matchMedia('(orientation: landscape) and (max-height: 500px) and (min-width: 560px)');
    const on = () => setBig(q.matches);
    if (q.matches) on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  const clip = clipOf(cur);

  const go = (s: Scene | undefined) => {
    if (!s) return;
    setId(s.id);
    const c = clipOf(s);
    if (c) player.play(c.from, c.to); else player.pause();
  };
  const player = useClip(vid, clip?.from ?? 0, () => {
    const next = chain ? list.slice(at + 1).find((s) => s.start != null) : undefined;
    if (next) go(next); else player.pause();
  });
  // 영상 안의 재생 버튼으로 처음 트는 경우에도 구간 끝에서 멈추게 한다.
  useEffect(() => { player.arm(clip?.to ?? Infinity); }, [clip?.to, player.arm]);
  useEffect(() => { if (player.state === 'ready') player.rate(slow ? 0.5 : 1); }, [slow, player.state, player.rate]);

  const label = async (patch: Partial<{ tag: Tag; mark: Mark }>) => {
    setSaving(true);
    try { await updateScene({ ...cur, ...patch }); await reload(); } catch (e) { notify.error((e as Error).message); } finally { setSaving(false); }
  };
  const { title, text } = splitBody(cur.body);
  const ua = detectInApp(navigator.userAgent);
  const out = ua && escapeUrl(ua, location.href);
  const tags = TAGS.filter((t) => res.scenes.some((s) => s.tag === t));
  const marks = MARKS.filter((t) => res.scenes.some((s) => s.mark === t));

  return (
    <>
      <div className={`sc${big ? ' is-big' : ''}`} ref={top}>
        {vid && (
          <div className="sc-video">
            <div className="sc-frame" ref={player.box} />
            {player.state !== 'ready' && (
              <div className="sc-cover">
                {player.state === 'loading' ? <p>영상을 불러오는 중입니다</p> : (
                  <><p>여기서는 영상이 열리지 않습니다</p>
                    <div className="bar"><Button label="유튜브에서 보기" href={watchUrl(vid, clip?.from ?? 0)} target="_blank" rel="noopener" />
                      {out && <Button label="다른 브라우저로 열기" href={out} />}</div></>
                )}
              </div>
            )}
          </div>
        )}
        <section className="panel sc-now" aria-label="지금 장면" ref={now}>
          <div className="sc-head">
            <h2>{title}</h2>
            <p className="muted">{cur.start == null ? '시간 확인 필요' : `${formatTime(cur.start)}${cur.end == null ? '' : `-${formatTime(cur.end)}`}`}{cur.by && `, ${cur.by}`}</p>
          </div>
          {text && <p className="sc-text">{text}</p>}
          <div className="sc-ctl">
            <Button label="이전" size="lg" isDisabled={at <= 0} onClick={() => go(list[at - 1])} />
            <Button label="다시 보기" size="lg" variant="primary" isDisabled={!vid || !clip || player.state !== 'ready'} onClick={() => go(cur)} />
            <Button label="다음" size="lg" isDisabled={at >= list.length - 1} onClick={() => go(list[at + 1])} />
            {big && <Button label="닫기" size="lg" onClick={closeBig} />}
          </div>
          {vid && !big && (
            <div className="chips">
              <button type="button" className="chip" onClick={openBig}>크게 보기</button>
              <button type="button" className="chip" aria-pressed={slow} onClick={() => setSlow(!slow)}>느리게 0.5배</button>
              <button type="button" className="chip" aria-pressed={chain} onClick={() => setChain(!chain)}>이어서 보기</button>
            </div>
          )}
          {cur.mine && !big && (
            <div className="field sc-own"><span>분류</span>
              <Pick label="상황" options={TAGS} value={cur.tag} disabled={saving} onPick={(t) => label({ tag: t })} />
              <Pick label="평가" options={MARKS} value={cur.mark} disabled={saving} onPick={(t) => label({ mark: t })} />
              <div className="bar"><Button label="이 장면 고치기" onClick={() => setEdit(cur)} /></div>
            </div>
          )}
        </section>
      </div>

      <section className="stack-sm" aria-label="장면 목록">
        <h2>장면 {list.length}개</h2>
        {(tags.length > 0 || marks.length > 0) && (
          <div className="bar"><Pick label="상황으로 고르기" options={tags} value={tag} onPick={setTag} /><Pick label="평가로 고르기" options={marks} value={mark} onPick={setMark} /></div>
        )}
        {list.length === 0 && <p className="muted">이 분류의 장면이 없습니다.</p>}
        {list.length > 0 && <ol className="rows panel">
          {list.map((s) => (
            <li key={s.id}>
              <button type="button" className="row sc-row" aria-current={s.id === cur.id} onClick={() => { go(s); (matchMedia('(max-width: 899px)').matches ? now : top).current?.scrollIntoView({ block: 'start' }); }}>
                <span className="sc-time">{s.start == null ? '시간 없음' : formatTime(s.start)}</span>
                <span className="sc-title">{splitBody(s.body).title}</span>
                {(s.tag || s.mark) && <span className="row-end muted">{[s.tag, s.mark].filter(Boolean).join(' ')}</span>}
              </button>
            </li>
          ))}
        </ol>}
      </section>
      <SceneSheet scene={edit} onClose={() => setEdit(null)} onSaved={reload} />
    </>
  );
}

function Scenes() {
  const { data } = useData();
  const me = useMeInfo();
  const [mid, setMid] = useState<number | null>(null);
  const [res, setRes] = useState<MatchScenes | null>(null);
  const [err, setErr] = useState(false);
  const [adding, setAdding] = useState(false);
  const seq = useRef(0);
  useEffect(() => { setMid(Number(new URLSearchParams(location.search).get('id')) || 0); }, []);
  const load = useCallback(async () => {
    if (!mid) return;
    const n = ++seq.current;   // 로그인이 바뀌는 사이 늦게 온 옛 응답을 버린다
    try { const r = await fetchMatchScenes(mid); if (n === seq.current) { setRes(r); setErr(false); } }
    catch { if (n === seq.current) setErr(true); }
  }, [mid]);
  useEffect(() => { setRes(null); load(); }, [load, me.login, me.num, me.admin]);

  const m = data?.matches.find((x) => x.id === mid);
  const back = <a className="back" href={href('/matches/')}>지난 경기</a>;
  if (data && mid !== null && !m) return <div className="stack">{back}<EmptyState title="경기를 찾을 수 없습니다" description="지난 경기에서 다시 골라 주세요." /></div>;
  if (err && !res) return <div className="stack">{back}<EmptyState title="장면을 불러오지 못했습니다" description="인터넷 연결을 확인해 주세요." actions={<Button label="다시 시도" onClick={load} />} /></div>;
  if (!m || !res) return <Loading />;
  const name = `${M.matchLabel(m.date, Number(seoulToday().slice(0, 4)))}${m.opponent ? ` ${m.opponent}전` : ''}`;
  return (
    <div className="stack">
      {back}
      <div className="panel-head"><h1 className="page-title sc-page">{name}</h1>{res.canWrite && <Button label="장면 올리기" variant={res.scenes.length ? 'secondary' : 'primary'} onClick={() => setAdding(true)} />}</div>
      {res.locked ? <Locked login={res.login} total={res.total} />
        : res.scenes.length === 0 ? <EmptyState title="아직 장면이 없습니다" description={res.canWrite ? '메모를 붙여 넣으면 장면으로 나뉩니다.' : '올라오면 여기에 보입니다.'} />
        : <Viewer m={m} res={res} reload={load} />}
      {res.canWrite && <AddSheet open={adding} matchId={m.id} onClose={() => setAdding(false)} onSaved={load} />}
    </div>
  );
}

export default function ScenesApp() {
  return <ThemeRoot><Scenes /></ThemeRoot>;
}
