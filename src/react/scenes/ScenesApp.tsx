// 장면 보기(2026-12-30) — 위에 영상, 아래에 그 장면의 설명. 주소는 /matches/scenes/?id=경기번호.
// 볼 수 있는지는 서버가 정한다. 여기로 온 것은 전부 보여도 되는 것이다.
import BeforeMatch from '../matches/BeforeMatch';
import { useBackClose } from '../backClose';
import { Badge } from '@astryxdesign/core/Badge';
import { Button } from '@astryxdesign/core/Button';
import { DropdownMenu } from '@astryxdesign/core/DropdownMenu';
import { MoreMenu } from '@astryxdesign/core/MoreMenu';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '@astryxdesign/core/Icon';
import { AdmIcon, useAdminOver } from '../admin';
import { claimedNums, fetchMatchScenes, likeScene, updateScene, type MatchScenes } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { sceneInviteText } from '../../lib/kakao';
import { detectInApp, escapeUrl } from '../../lib/inapp';
import * as M from '../../lib/matches';
import { MARKS, clipOf, formatTime, readLabel, readNote, scopeNote, splitBody, videoId, watchUrl, type Mark, type Scene } from '../../lib/scenes';
import type { Match } from '../../lib/types';
import { href } from '../../lib/url';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Loading, useMedia, useNotify } from '../ui';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import CopySheet from '../kakao/CopySheet';
import MatchInfo from '../matches/MatchInfo';
import { RESULT_BADGE } from '../matches/MatchItem';
import AddSheet from './AddSheet';
import { FACE, MarkFace, Pick, SAY } from './MarkPick';
import SceneSheet from './SceneSheet';
import Thread, { ThreadLine } from './Thread';
import TimeText from './TimeText';
import { useClip } from './useClip';
import { useReads } from './useReads';

/** 전체 화면 단축키 — 스페이스바는 재생과 멈춤, 좌우 화살표는 이전·다음 피드백. */
function useBigKeys(big: boolean, toggle: () => void, turn?: (by: number) => void) {
  const act = useRef({ toggle, turn });
  act.current = { toggle, turn };
  useEffect(() => {
    if (!big) return;
    let tab = false;
    const drop = () => (document.activeElement as HTMLElement | null)?.blur?.();
    const onKey = (e: KeyboardEvent) => {
      tab = e.key === 'Tab';
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.('input, textarea, [role="menu"]') || document.querySelector('dialog[open]')) return;
      if (e.key === 'ArrowLeft') act.current.turn?.(-1);
      else if (e.key === 'ArrowRight') act.current.turn?.(1);
      else if (e.key === ' ' && !(e.target as HTMLElement).closest?.('button, a')) { e.preventDefault(); if (!e.repeat) act.current.toggle(); }
    };
    // 마우스로 누른 버튼에 초점이 남으면 스페이스바가 그 버튼을 또 누른다. 탭 키로 옮겨 간 초점은 그대로 둔다.
    const onClick = (e: MouseEvent) => { if (e.detail > 0 && document.activeElement?.matches('.is-big button:not([role^="menu"], [aria-expanded="true"])')) drop(); };
    // 영상을 누르면 초점이 유튜브로 넘어가 단축키가 끊긴다. 눌러서 넘어간 것이면 되찾아 온다.
    const onBlur = () => setTimeout(() => { if (!tab && document.activeElement?.tagName === 'IFRAME') { drop(); window.focus(); } }, 0);
    drop();
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    window.addEventListener('blur', onBlur);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('click', onClick); window.removeEventListener('blur', onBlur); };
  }, [big]);
}

// 아이패드와 「데스크톱 사이트 요청」은 자기를 맥이라고 알린다. 맥에는 터치 화면이 없다.
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

function useBig() {
  // 전체 화면 — 화면을 다 덮고, 폰을 세로로 들고 있으면 눕혀서 채운다. 재생기는 옮기지 않아 끊기지 않는다.
  const [big, setBig] = useState(false);
  const back = useRef<number | null>(null);   // 전체 화면 동안 뒤 화면이 짧아져 스크롤이 풀린다. 보던 자리를 적어 두고 닫을 때 돌린다
  const show = () => { back.current ??= scrollY; setBig(true); };
  // 아이폰·아이패드는 덮기만 한다. 브라우저 전체 화면은 X 단추를 우리 화면 위에 얹고, 아래로 쓸면 닫히고,
  // 주소창 자리를 다시 잡으면 화면이 통째로 내려가 위에 빈 띠가 남는다(2027-01-02 iOS 27.3).
  const openBig = () => { show(); if (!isIOS()) document.documentElement.requestFullscreen?.().catch(() => {}); };
  // 브라우저가 전체 화면을 끝낸 뒤에(onFs) 평소 화면을 그린다. 먼저 그리면 큰 창에 평소 배치가 한 번 비치고 스크롤 자리도 어긋난다.
  const closeBig = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => setBig(false)); else setBig(false); };
  useLayoutEffect(() => {
    const y = back.current;
    if (big || y == null) return;
    back.current = null;
    window.scrollTo(0, y);
    if (Math.abs(scrollY - y) < 2) return;
    // 창이 아직 전체 화면 크기라 덜 내려갔다. 제 크기로 돌아오면 한 번 더.
    const again = () => window.scrollTo(0, y);
    const stop = () => window.removeEventListener('resize', again);
    window.addEventListener('resize', again);
    const t = setTimeout(stop, 1000);
    return () => { clearTimeout(t); stop(); };
  }, [big]);
  useEffect(() => {
    if (!big) return;
    const onFs = () => { if (!document.fullscreenElement) setBig(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) closeBig(); };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('keydown', onKey);
    document.documentElement.style.overflow = 'hidden';
    return () => { document.removeEventListener('fullscreenchange', onFs); document.removeEventListener('keydown', onKey); document.documentElement.style.overflow = ''; };
  }, [big]);
  // 폰을 가로로 돌리면 저절로 크게, 세로로 되돌리면 원래대로.
  useEffect(() => {
    const q = matchMedia('(orientation: landscape) and (max-height: 500px) and (min-width: 560px)');
    const on = () => { if (q.matches) show(); else closeBig(); };
    if (q.matches) on();
    q.addEventListener('change', on);
    return () => q.removeEventListener('change', on);
  }, []);
  return { big, openBig, closeBig };
}

/** 영상만. 장면이 없거나 아직 로그인하지 않았을 때도 경기는 여기서 바로 본다. */
function VideoOnly({ m, add, hold }: { m: Match; add?: () => void; hold: HoldRef }) {
  const vid = videoId(m.video);
  const player = useClip(vid, 0, () => {});
  useHold(hold, player);
  const { big, openBig, closeBig } = useBig();
  useBigKeys(big, player.toggle);
  if (!vid) return null;
  return (
    <div className={`sc${big ? ' is-big' : ''}`}>
      <VideoBox vid={vid} player={player} from={0} />
      {big ? <section className="panel sc-now"><BigBar player={player} quarters={m.quarters} onTime={(s) => player.play(s, Infinity)} onClose={closeBig} end={add && <button type="button" className="fs-b fs-solo" onClick={add}>피드백 등록</button>} /></section>
        : <div className="sc-bar"><PlayerTools player={player} quarters={m.quarters} onTime={(s) => player.play(s, Infinity)} openBig={openBig} /></div>}
    </div>
  );
}
// 유튜브가 되는 속도 가운데 다섯 — 느리게 둘은 동작을 뜯어보려고, 빠르게 둘은 넘겨 보려고.
const RATES = [0.25, 0.5, 1, 1.5, 2];
type Player = ReturnType<typeof useClip>;
/** 재생기는 아래 화면이 쥐고 있고 등록 창은 위에서 연다. 그 사이를 잇는다. */
type HoldRef = React.RefObject<Player['hold'] | null>;
function useHold(ref: HoldRef, player: Player) { useEffect(() => { ref.current = player.hold; return () => { ref.current = null; }; }, [ref, player.hold]); }
/** 영상 바로 아래 오른쪽: 쿼터, 재생 속도, 전체 화면. */
function PlayerTools({ player, quarters, onTime, openBig }: { player: Player; quarters?: number[]; onTime?: (sec: number) => void; openBig: () => void }) {
  return (
    <div className="sc-tools">
      {quarters && onTime && <DropdownMenu button={{ label: '쿼터', isDisabled: player.state !== 'ready' }} alignment="end" items={quarters.map((s, i) => ({ label: `${i + 1}쿼터 ${formatTime(s)}`, onClick: () => onTime(s) }))} />}
      <DropdownMenu button={{ label: `${player.rate}×`, 'aria-label': `재생 속도 ${player.rate}배`, isDisabled: player.state !== 'ready' }} alignment="end" items={RATES.map((r) => ({ label: `${r}×`, onClick: () => player.speed(r) }))} />
      <Button label="전체 화면" onClick={openBig} />
    </div>
  );
}
/** 전체 화면의 쿼터. 폰에서는 화면째 눕혀 놓아 밖에 뜨는 메뉴는 방향이 어긋난다. 그래서 조작 줄 안에서 편다. */
function Quarters({ quarters, onTime, off }: { quarters: number[]; onTime: (sec: number) => void; off: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', out); window.addEventListener('blur', out);
    return () => { document.removeEventListener('pointerdown', out); window.removeEventListener('blur', out); };
  }, [open]);
  return (
    <div className="fs-q" ref={box}>
      <button type="button" className="fs-b fs-solo" aria-expanded={open} disabled={off} onClick={() => setOpen(!open)}>쿼터</button>
      {open && <div className="fs-menu" role="group" aria-label="쿼터 이동">{quarters.map((s, i) => <button key={s} type="button" className="fs-b" onClick={() => { onTime(s); setOpen(false); }}>{i + 1}쿼터 {formatTime(s)}</button>)}</div>}
    </div>
  );
}
/** 전체 화면의 조작 줄. 왼쪽 위치, 가운데 넘기기와 배속, 오른쪽 피드백 접기와 닫기. */
function BigBar({ player, quarters, onTime, info, nav, end, onClose }: { player: Player; quarters?: number[]; onTime?: (sec: number) => void; info?: string; nav?: React.ReactNode; end?: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fs-bar">
      <p className="fs-info">{info}</p>
      <div className="fs-mid">
        {nav && <div className="fs-group" role="group" aria-label="피드백 넘기기">{nav}</div>}
        {quarters && onTime && <Quarters quarters={quarters} onTime={onTime} off={player.state !== 'ready'} />}
        <div className="fs-group fs-rate" role="group" aria-label="재생 속도">
          {RATES.map((r) => <button key={r} type="button" className="fs-b" aria-pressed={player.rate === r} aria-label={`${r}배`} disabled={player.state !== 'ready'} onClick={() => player.speed(r)}>{r}×</button>)}
        </div>
      </div>
      <div className="fs-end">{end}<button type="button" className="fs-b fs-solo" onClick={onClose}>닫기</button></div>
    </div>
  );
}
/** 전체 화면 오른쪽의 피드백 칸. 대화처럼 쌓아 두고, 고른 것만 다 펼친다. */
const isNew = (s: Scene) => s.who.length > 0 && s.myReads === 0;   // 나를 골라 준 것 가운데 아직 안 읽은 것

/** 재생목록 한 줄(유튜브 영상 옆 목록처럼): 번호나 ▶, 시간, 글 두 줄, 아래에 이름과 표시. 첫 문장만 두면 「잘 봤음. 근데 ~」가 칭찬으로 읽혀서 본문을 그대로 두 줄까지 보인다. */
function PlayRow({ s, i, on, note, children, onPick }: { s: Scene; i: number; on: boolean; note?: React.ReactNode; children?: React.ReactNode; onPick: (li: HTMLElement | null) => void }) {
  return (
    <li className="pl-item" aria-current={on || undefined}>
      <button type="button" className="pl-row" onClick={(e) => onPick(e.currentTarget.closest('li'))}>
        <span className="pl-no" aria-hidden="true">{on ? '▶\uFE0E' : i + 1}</span>
        <span className="pl-time">{s.start == null ? '시간 없음' : formatTime(s.start)}</span>
        <span className="pl-main"><span className="pl-title">{s.body}</span>{note}</span>
      </button>
      {children}
    </li>
  );
}
/** 고른 줄을 목록 칸 안에 둔다. 누른 줄은 위의 펼친 글이 접혀도 누른 자리에 그대로 있고(hold), 아래가 잘리면 그만큼만 올린다. view 는 칸을 새로 그리는 때. 화면은 움직이지 않는다. */
function useFollow(id: number, view: string) {
  const box = useRef<HTMLDivElement>(null);
  const spot = useRef<number | null>(null);
  const hold = (li: HTMLElement | null) => { spot.current = li && box.current ? li.offsetTop - box.current.scrollTop : null; };
  useLayoutEffect(() => {
    const ol = box.current, li = ol?.querySelector<HTMLElement>('[aria-current="true"]');
    const at = spot.current; spot.current = null;
    if (ol && li) ol.scrollTop = li.offsetTop - Math.max(8, Math.min(at ?? li.offsetTop - ol.scrollTop, ol.clientHeight - li.offsetHeight - 8));
  }, [id, view]);
  return { box, hold };
}

function VideoBox({ vid, player, from }: { vid: string; player: ReturnType<typeof useClip>; from: number }) {
  const ua = detectInApp(navigator.userAgent);
  const out = ua && escapeUrl(ua, location.href);
  return (
    <div className="sc-video">
      <div className="sc-frame" ref={player.box} />
      {player.state !== 'ready' && (
        <div className="sc-cover">
          {player.state === 'loading' ? <p>영상을 불러오는 중입니다</p> : (
            <><p>여기서는 영상이 열리지 않습니다</p>
              <div className="bar"><Button label="유튜브로 이동" href={watchUrl(vid, from)} target="_blank" rel="noopener" />
                {out && <Button label="외부 브라우저" href={out} />}</div></>
          )}
        </div>
      )}
    </div>
  );
}

function Locked({ login, total }: { login: boolean; total: number }) {
  return (
    <section className="panel">
      <h2>{total > 0 ? `피드백이 ${total}개 있습니다` : '피드백은 로그인하면 보입니다'}</h2>
      <p>{login ? '내 이름을 고르면 볼 수 있습니다.' : '로그인하면 팀 명단과 나에게 온 피드백까지 볼 수 있습니다.'}</p>
      <div className="bar"><Button label={login ? '이름 선택' : '로그인'} variant="primary" size="lg" onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} /></div>
    </section>
  );
}

/** 내가 볼 수 없는 피드백. 내용은 서버가 보내지 않고, 적은 사실(시간과 누가 누구에게)만 보인다. */
function Others({ rows }: { rows: MatchScenes['others'] }) {
  if (!rows.length) return null;
  return (
    <div className="pl-others">
      <h3>다른 팀원의 피드백 <span className="pl-count">{rows.length}개</span></h3>
      <p className="muted">적은 사실만 보이고, 내용은 공개 범위에 든 사람만 봅니다.</p>
      <ul>{rows.map((r, i) => <li key={i}><span className="muted">{r.start == null ? '시간 없음' : formatTime(r.start)}</span><span>{r.by || '탈퇴한 선수'}{r.to.length > 0 ? ` → ${r.to.join(', ')}` : r.secret && ' · 나만 보기'}</span></li>)}</ul>
    </div>
  );
}

function Viewer({ m, res, reload, info, add, hold, wrote: made }: { wrote: number | null; m: Match; res: MatchScenes; reload: () => Promise<void>; info: React.ReactNode; add?: () => void; hold: HoldRef }) {
  const notify = useNotify();
  const adminOver = useAdminOver();
  const vid = videoId(m.video);
  const [mark, setMark] = useState<Mark>('');
  const list = useMemo(() => res.scenes.filter((s) => !mark || s.mark === mark), [res, mark]);
  const [id, setId] = useState<number | null>(() => {
    const want = Number(new URLSearchParams(location.search).get('s'));   // 홈의 「받은 피드백」에서 고른 것
    return (res.scenes.find((s) => s.id === want) ?? res.scenes.find(isNew) ?? res.scenes.find((s) => s.start != null) ?? res.scenes[0]).id;
  });
  const cur: Scene = res.scenes.find((s) => s.id === id) ?? res.scenes[0];
  const seen = useReads(cur);
  const at = list.findIndex((s) => s.id === cur.id);
  const [chain, setChain] = useState(false);
  const [edit, setEdit] = useState<Scene | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const draft = drafts[cur.id] ?? '';
  const [thread, setThread] = useState(false);
  const [saving, setSaving] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const now = useRef<HTMLDivElement & HTMLElement>(null);
  const { big, openBig, closeBig } = useBig();
  const clip = clipOf(cur);
  const toTop = () => { if (top.current) window.scrollTo(0, scrollY + top.current.getBoundingClientRect().top - 72); };   // 상단 바 56 + 여백 16

  const go = (s: Scene | undefined) => {
    if (!s) return;
    setId(s.id);
    const c = clipOf(s);
    if (c) player.play(c.from, c.to); else player.pause();
  };
  const [side, setSide] = useState(true);   // 전체 화면의 피드백 칸을 펼쳤는가
  const player = useClip(vid, clip?.from ?? 0, () => {
    const next = chain && !(thread && !wide) && !draft ? list.slice(at + 1).find((s) => s.start != null) : undefined;
    if (next) go(next); else player.pause();
  }, cur.start != null && new URLSearchParams(location.search).get('s') === String(cur.id));
  useHold(hold, player);
  useBigKeys(big, player.toggle, (by) => go(list[at + by]));
  // 폰에서는 댓글이 화면을 덮으니 뒤 화면을 멈춘다. 닫으면 보던 자리로 돌린다.
  const wide = useMedia('(min-width: 900px)');
  const tablet = useMedia('(min-width: 600px)');   // 목록을 촘촘하게 그릴 폭. 폰은 크게 둔다
  const roomy = useMedia('(min-width: 501px) and (min-height: 501px)');   // 전체 화면 안에서 댓글까지 펼칠 만한가. 폰은 전체 화면을 닫고 영상 아래에 연다
  const shown = thread && !big && !wide;
  const { box, hold: holdRow } = useFollow(cur.id, `${big} ${side} ${wide}`);
  useEffect(() => {
    if (!shown) return;
    const y = scrollY, root = document.documentElement;
    root.classList.add('has-thread');
    return () => { root.classList.remove('has-thread'); window.scrollTo(0, y); };
  }, [shown]);
  const opener = useRef<HTMLDivElement>(null);
  const closeThread = () => { setThread(false); requestAnimationFrame(() => opener.current?.querySelector<HTMLElement>('.th-line')?.focus({ preventScroll: true })); };
  useBackClose(shown, closeThread);
  // 방금 등록한 글을 골라 보여 준다. 거르던 것이 있으면 풀어야 목록에 보인다.
  useEffect(() => {
    if (made == null) return;
    setMark(''); setId(made);
    if (!big && !wide) requestAnimationFrame(() => now.current?.scrollIntoView({ block: 'start' }));
  }, [made]);
  // 영상 안의 재생 버튼으로 처음 트는 경우에도 구간 끝에서 멈추게 한다.
  useEffect(() => { player.arm(clip?.from ?? 0, clip?.to ?? Infinity); }, [clip?.from, clip?.to, player.arm]);

  // 글이나 댓글 속 시간 — 그때부터 멈추지 않고 이어 본다.
  const jump = vid ? (sec: number) => { player.play(sec, Infinity); if (!big && !matchMedia('(max-width: 899px)').matches) toTop(); } : undefined;
  const span = cur.start == null ? '시간 확인 필요' : `${formatTime(cur.start)}${cur.end == null ? '' : `-${formatTime(cur.end)}`}`;

  const label = async (patch: { mark: Mark }) => {
    setSaving(true);
    try { await updateScene({ ...cur, ...patch }); await reload(); } catch (e) { notify.error((e as Error).message); } finally { setSaving(false); }
  };
  const like = async () => {
    setSaving(true);
    try { await likeScene(cur.id, !cur.liked); await reload(); } catch (e) { notify.error((e as Error).message); } finally { setSaving(false); }
  };
  const { title, text } = splitBody(cur.body);
  // 모두 같은 사람 것이면(받은 피드백만 보이는 팀원) 줄마다 이름을 되풀이하지 않는다.
  const named = new Set(list.map((s) => s.who.map((w) => w.num).join())).size > 1;
  const inList = big || wide, inThread = big ? roomy : wide;
  const over = cur.mine && adminOver(cur.by);   // 남의 글을 관리자로서 고치는 것
  const more = cur.mine && <span className={over ? 'sc-more adm-more' : 'sc-more'}><MoreMenu label="피드백 메뉴" isDisabled={saving} items={MARKS.map((t) => ({ label: `${FACE[t]} ${SAY[t]}${cur.mark === t ? ' 해제' : ''}`, onClick: () => { label({ mark: cur.mark === t ? '' : t }); } }))} /></span>;
  // 내가 남긴 피드백의 상대가 아직 로그인하지 않았으면 그 글로 초대한다. 못 읽었으면 묻지 않는다.
  const [joined, setJoined] = useState<Set<number> | null>(null);
  const wrote = res.scenes.some((s) => s.mine && s.who.length > 0);
  useEffect(() => { if (wrote) claimedNums().then((r) => setJoined(r.length ? new Set(r) : null)).catch(() => {}); }, [wrote]);
  const [inviting, setInviting] = useState(false);
  const away = cur.mine && joined ? cur.who.filter((w) => !joined.has(w.num)) : [];
  const body = text && <p key={cur.id} className="sc-text"><TimeText text={text} who={cur.who} onTime={jump} /></p>;
  const acts = (<>
    {away.length > 0 && <p className="muted">{away.map((w) => w.name).join(', ')} 선수는 로그인 전이라 아직 못 봅니다.</p>}
    <div className="chips sc-act" ref={opener}>
      {cur.canLike || cur.liked
        ? <button type="button" className="chip" aria-pressed={cur.liked} disabled={saving} onClick={like}><span aria-hidden="true">{cur.liked ? '♥\uFE0E' : '♡'}</span>좋아요{cur.likes > 0 && ` ${cur.likes}`}</button>
        : cur.likes > 0 && <span className="muted">좋아요 {cur.likes}</span>}
      {!inThread && <ThreadLine scene={cur} canReply={res.canReply} open={thread} onOpen={() => { if (big) closeBig(); setThread(true); }} />}
      {cur.mine && <button type="button" className={over ? 'chip adm' : 'chip'} disabled={saving} onClick={() => setEdit(cur)}>{over && <AdmIcon />}수정</button>}
      {away.length > 0 && <button type="button" className="chip" onClick={() => setInviting(true)}>초대 글 복사</button>}
      {inList && (inThread ? more : cur.mine && <Pick label="평가" options={MARKS} value={cur.mark} disabled={saving} onPick={(v) => { label({ mark: v }); }} />)}
    </div>
  </>);
  // PC와 전체 화면: 고른 피드백은 목록 안에서 펼친다. 글과 좋아요, 댓글이 한자리에 있다.
  const opened = inList && (
    <div className="pl-open">
      {text !== cur.body && <p><b><TimeText text={title} who={cur.who} onTime={jump} /></b></p>}
      {body}
      {cur.reads.length > 1 && <p className="muted">{cur.reads.map((r) => `${r.name} ${readLabel(r.n)}`).join(', ')}</p>}
      {acts}
      {inThread && (res.canReply || cur.replies.length > 0) && <Thread key={`th${cur.id}`} inline scene={cur} canReply={res.canReply} draft={draft} onDraft={(v) => setDrafts((all) => ({ ...all, [cur.id]: v }))} reload={reload} onTime={jump} onClose={closeThread} />}
    </div>
  );
  const facts = (s: Scene) => [s.end != null && s.start != null && `${formatTime(s.start)}-${formatTime(s.end)}`, s.by, scopeNote(s), s.reads.length < 2 && readNote(seen(s))];
  const marks = MARKS.filter((t) => res.scenes.some((s) => s.mark === t));

  const head = <h2>피드백 <span className="pl-count">{at >= 0 && list.length > 1 ? `${at + 1} / ${list.length}` : `${list.length}개`}</span></h2>;
  const serial = vid && list.length > 1 && <button type="button" className="chip" aria-pressed={chain} onClick={() => setChain(!chain)}>연속 재생</button>;
  // 평소 화면의 오른쪽 칸과 전체 화면의 칸이 같은 목록을 쓴다. 한쪽에만 있는 버튼이 생기지 않게 한다.
  const rows = (<>
        {(big || marks.length > 0) && <div className="pl-tools">
          {big && serial}
          {big && add && <button type="button" className="chip" onClick={add}>피드백 등록</button>}
          {marks.length > 0 && <Pick label="평가 필터" options={marks} value={mark} onPick={setMark} />}
        </div>}
        {list.length === 0 && <p className="muted">이 평가의 피드백이 없습니다.</p>}
        {list.length > 0 && <ol className="pl-list">
          {list.map((s, i) => (
            <PlayRow key={s.id} s={s} i={i} on={s.id === cur.id} onPick={(li) => { holdRow(li); go(s); if (big) return; if (wide) toTop(); else now.current?.scrollIntoView({ block: 'start' }); }} note={<span className="sc-meta">
              {(opened && s.id === cur.id ? facts(s) : [named && s.scope === 'only' ? s.who.map((w) => w.name).join(', ') : s.by, s.scope === 'me' && scopeNote(s), s.replies.length > 0 && `댓글 ${s.replies.length}`, !isNew(seen(s)) && readNote(seen(s))]).filter(Boolean).map((x) => String(x).replaceAll(' ', '\u00A0')).join(' · ')}{s.mark && <> · <MarkFace mark={s.mark} /></>}{!(opened && s.id === cur.id) && isNew(seen(s)) && <> <Badge variant="info" label="NEW" /></>}
            </span>}>{s.id === cur.id && opened}</PlayRow>
          ))}
        </ol>}
        {!mark && <Others rows={res.others} />}
  </>);

  return (<>
    <div className={`sc-wrap${shown ? ' is-thread' : ''}${vid ? '' : ' no-video'}`}>
      <div className={`sc${big ? ` is-big${side ? ' has-side' : ''}` : ''}`} ref={top}>
        {vid && <VideoBox vid={vid} player={player} from={clip?.from ?? 0} />}
        {!big && (vid || list.length > 1) && (
          <div className="sc-bar" ref={now}>
            {list.length > 1 && <Button label="이전" isIconOnly icon={<Icon icon="chevronLeft" size="md" color="inherit" />} isDisabled={at <= 0} onClick={() => go(list[at - 1])} />}
            {list.length > 1 && <Button label="다음" isIconOnly icon={<Icon icon="chevronRight" size="md" color="inherit" />} isDisabled={at >= list.length - 1} onClick={() => go(list[at + 1])} />}
            {vid && <PlayerTools player={player} quarters={m.quarters} onTime={jump} openBig={openBig} />}
          </div>
        )}
        {wide && !big && info}
        {(big || !wide) && <section className="panel sc-now" aria-label="선택한 피드백" ref={vid || list.length > 1 ? undefined : now}>
          {big ? (
            <>
              {side && <section className="fs-panel pl-dense" aria-label="피드백 목록">
                <div className="fs-head">{head}<button type="button" className="fs-b" aria-label="피드백 접기" title="접기" onClick={() => setSide(false)}><Icon icon="close" size="md" color="inherit" /></button></div>
                <div className="pl-scroll" ref={box}>
                  {rows}
                  {info}
                </div>
              </section>}
              <BigBar player={player} quarters={m.quarters} onTime={jump} onClose={closeBig} info={[list.length > 1 && at >= 0 && `${at + 1} / ${list.length}`, span].filter(Boolean).join(' · ')} nav={<>
                {list.length > 1 && <button type="button" className="fs-b" aria-label="이전" title="이전" disabled={at <= 0} onClick={() => go(list[at - 1])}><Icon icon="chevronLeft" size="md" color="inherit" /></button>}
                <button type="button" className="fs-b fs-play" disabled={!vid || !clip || player.state !== 'ready'} onClick={() => go(cur)}>구간 재생</button>
                {list.length > 1 && <button type="button" className="fs-b" aria-label="다음" title="다음" disabled={at >= list.length - 1} onClick={() => go(list[at + 1])}><Icon icon="chevronRight" size="md" color="inherit" /></button>}
              </>} end={<button type="button" className="fs-b fs-solo" aria-pressed={side} onClick={() => setSide(!side)}>피드백</button>} />
            </>
          ) : (<>
          <div className="sc-head">
            {text !== cur.body && <h2><TimeText text={title} who={cur.who} onTime={jump} /></h2>}
            <p className="muted">
              {vid && cur.start != null ? <button type="button" className="sc-jump" aria-label={`${span} 재생`} onClick={() => go(cur)}>{span}</button> : span}
              {[cur.by, scopeNote(cur), cur.reads.length < 2 && readNote(seen(cur))].filter(Boolean).map((x) => ` · ${String(x).replaceAll(' ', '\u00A0')}`).join('')}{cur.mark && <> · <MarkFace mark={cur.mark} /></>}
            </p>
            {cur.reads.length > 1 && <p className="muted">{cur.reads.map((r) => `${r.name} ${readLabel(r.n)}`).join(', ')}</p>}
            {more}
          </div>
          {body}
          {acts}
          </>)}
        </section>}
      </div>

      {!big && <section className={tablet ? 'pl pl-dense' : 'pl'} aria-label="피드백 목록">
        <div className="panel-head">{head}{serial}</div>
        <div className="pl-scroll" ref={box}>{rows}</div>
      </section>}
      {shown && <Thread key={cur.id} scene={cur} canReply={res.canReply} draft={draft} onDraft={(v) => setDrafts((all) => ({ ...all, [cur.id]: v }))} reload={reload} onTime={jump} onClose={closeThread} />}
      <CopySheet title="초대 글" label={`${away.map((w) => w.name).join(', ')} 선수에게 보낼 글`} open={inviting && away.length > 0} onClose={() => setInviting(false)}
        text={inviting ? sceneInviteText(m.date, cur.start == null ? '' : span, cur.body, `${location.origin}${href(`/matches/scenes/?id=${m.id}&s=${cur.id}&login=1`)}`) : ''} />
      <SceneSheet scene={edit} match={m} length={player.length} onClose={() => setEdit(null)} onSaved={reload} />
    </div>
    {!wide && info}
  </>);
}

function Scenes() {
  const { data } = useData();
  const me = useMeInfo();
  const [mid, setMid] = useState<number | null>(null);
  const [res, setRes] = useState<MatchScenes | null>(null);
  const [err, setErr] = useState(false);
  const [adding, setAdding] = useState(false);
  const [wrote, setWrote] = useState<number | null>(null);
  const hold: HoldRef = useRef(null);
  const held = useRef<ReturnType<Player['hold']> | null>(null);
  const seq = useRef(0);
  useEffect(() => { setMid(Number(new URLSearchParams(location.search).get('id')) || 0); }, []);
  const load = useCallback(async () => {
    if (!mid) return;
    const n = ++seq.current;   // 로그인이 바뀌는 사이 늦게 온 옛 응답을 버린다
    try { const r = await fetchMatchScenes(mid); if (n === seq.current) { setRes(r); setErr(false); } return r; }
    catch { if (n === seq.current) setErr(true); }
  }, [mid]);
  // 로그아웃하거나 계정이 바뀌면 먼저 비운다. 처음 뜰 때 로그인 정보가 늦게 읽힌 것뿐이면 그대로 두고 새로 받는다(비우면 재생기가 두 번 만들어진다).
  const wasIn = useRef(false);
  useEffect(() => { if (wasIn.current) setRes(null); wasIn.current = me.login; load(); }, [load, me.login, me.num, me.admin]);

  const m = data?.matches.find((x) => x.id === mid);
  const back = <a className="back" href={href('/matches/')}>지난 경기</a>;
  if (data && mid !== null && !m) return <div className="stack">{back}<EmptyState title="경기를 찾을 수 없습니다" description="지난 경기에서 다시 골라 주세요." /></div>;
  const info = m && data && <MatchInfo m={m} data={data} />;
  // 아직 안 치른 경기 — 공지 링크로 온 팀원에게 팀부터 보인다
  if (m && m.date >= seoulToday() && !m.video && !res?.scenes.length) return <div className="stack">{back}<div className="panel-head"><h1 className="page-title sc-page">{M.matchLabel(m.date, Number(seoulToday().slice(0, 4)))}{m.opponent ? ` ${m.opponent}전` : ''}</h1><Badge variant="info" label={M.daysLeft(m.date, seoulToday())} /></div>{data && (data.limited ? <MemberOnly /> : <BeforeMatch m={m} data={data} />)}</div>;
  if (err && !res) return <div className="stack">{back}<EmptyState title="피드백을 불러오지 못했습니다" description="인터넷 연결을 확인해 주세요." actions={<Button label="다시 시도" onClick={load} />} />{info}</div>;
  if (!m || !res) return <Loading />;
  const name = `${M.matchLabel(m.date, Number(seoulToday().slice(0, 4)))}${m.opponent ? ` ${m.opponent}전` : ''}`;
  const result = M.resultOf(m);
  const openAdd = () => { held.current = hold.current?.() ?? null; setAdding(true); };
  const closeAdd = () => { setAdding(false); held.current?.resume(); };
  const saved = async () => {
    const old = new Set(res.scenes.map((s) => s.id));
    const made = (await load())?.scenes.filter((s) => s.mine && !old.has(s.id)) ?? [];
    if (made.length) setWrote(made[0].id);   // 여러 개면 가장 앞 장면
  };
  const add = res.canWrite ? openAdd : undefined;
  return (
    <div className="stack">
      {back}
      <div className="panel-head"><h1 className="page-title sc-page">{name}</h1>{result && <Badge variant={RESULT_BADGE[result]} label={`${M.RESULT_KO[result]} ${m.scoreUs} : ${m.scoreThem}`} />}{res.canWrite && <Button label="피드백 등록" variant={res.scenes.length ? 'secondary' : 'primary'} onClick={openAdd} />}</div>
      {(res.locked || res.scenes.length === 0) && <VideoOnly m={m} add={add} hold={hold} />}
      {res.locked ? <Locked login={res.login} total={res.total} />
        : res.scenes.length === 0 && res.others.length > 0 ? <section className="panel" aria-label="다른 팀원의 피드백"><Others rows={res.others} /></section>
        : res.scenes.length === 0 ? <EmptyState title="등록된 피드백이 없습니다" description={res.canWrite ? (m.video ? '영상을 보다가 「피드백 등록」을 누르면 그 장면에 한 줄 남길 수 있습니다.' : '메모를 붙여 넣으면 시간별로 나뉘어 등록됩니다.') : '등록되면 여기에 보입니다.'} />
        : <Viewer m={m} res={res} reload={async () => { await load(); }} info={info} add={add} hold={hold} wrote={wrote} />}
      {(res.locked || res.scenes.length === 0) && info}
      {res.canWrite && <AddSheet open={adding} match={m} now={held.current?.now ?? 0} length={held.current?.length ?? 0} onClose={closeAdd} onSaved={saved} />}
    </div>
  );
}

export default function ScenesApp() {
  return <ThemeRoot><Scenes /></ThemeRoot>;
}
