// 유튜브 재생기를 붙이고 한 구간만 튼다. 스크립트는 볼 자격이 확인된 뒤 이 화면에서만 받는다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { passedEnd } from '../../lib/scenes';

type YTPlayer = { seekTo(s: number, ahead: boolean): void; playVideo(): void; pauseVideo(): void; getCurrentTime(): number; getDuration(): number; setPlaybackRate(r: number): void; getPlayerState(): number; mute(): void; destroy(): void };
type YTApi = { Player: new (el: HTMLElement, o: unknown) => YTPlayer };
type W = Window & { YT?: Partial<YTApi>; onYouTubeIframeAPIReady?: () => void };
export type ClipState = 'loading' | 'ready' | 'failed';
const WAIT = 10000;   // 이만큼 기다려도 안 뜨면 유튜브로 여는 길을 보여 준다(카톡 인앱에서 구글 요청이 멈춘 적이 있다)

let api: Promise<YTApi> | null = null;
function loadApi(): Promise<YTApi> {
  api ??= new Promise<YTApi>((ok, no) => {
    const w = window as W;
    if (w.YT?.Player) { ok(w.YT as YTApi); return; }
    w.onYouTubeIframeAPIReady = () => ok(w.YT as YTApi);
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.onerror = () => { api = null; no(new Error('재생기를 못 받음')); };
    document.head.append(s);
  });
  return api;
}

/** auto: 피드백을 눌러 들어온 화면 — 뜨는 대로 튼다. */
export function useClip(video: string | null, first: number, onEnd: () => void, auto = false) {
  const box = useRef<HTMLDivElement>(null);
  const player = useRef<YTPlayer | null>(null);
  const to = useRef<number>(Infinity);
  const from = useRef(first);
  const end = useRef(onEnd);
  end.current = onEnd;
  const start = useRef(first);
  const asked = useRef(auto);   // 재생기가 뜨기 전에 눌렀다 — 뜨는 대로 그 시간부터 튼다
  const [rate, setRate] = useState(1);   // 다음 피드백으로 넘어가도 그대로, 화면을 새로 열면 1배부터
  const [state, setState] = useState<ClipState>('loading');

  useEffect(() => {
    if (!video || !box.current) return;
    let live = true, before = 0;
    setState('loading');
    const slot = document.createElement('div');   // 유튜브가 이 칸을 iframe 으로 바꿔치기하므로 React 밖에서 만든다
    box.current.replaceChildren(slot);
    const late = setTimeout(() => { if (live) setState((s) => (s === 'loading' ? 'failed' : s)); }, WAIT);
    loadApi().then((yt) => {
      if (!live) return;
      // 누른 순간이 지난 뒤의 재생은 소리가 있으면 막는 브라우저가 있다(아이폰). 소리를 끄고 튼다 — 켜기는 영상 안 버튼.
      const quiet = () => { p.mute(); p.playVideo(); };
      const p = new yt.Player(slot, { videoId: video, width: '100%', height: '100%',
        playerVars: { playsinline: 1, rel: 0, start: start.current },
        events: { onReady: () => {
            if (!live) return;
            player.current = p; setState('ready');
            if (!asked.current) return;
            asked.current = false; p.seekTo(from.current, true); p.playVideo();
            // 막혔다는 알림이 안 오는 브라우저도 있어, 한참 시작 전(-1·5)이면 한 번 더 본다.
            setTimeout(() => { if (live && [-1, 5].includes(p.getPlayerState())) quiet(); }, 2500);
          },
          onAutoplayBlocked: () => { if (live) quiet(); }, onError: () => { if (live) setState('failed'); },
          onPlaybackRateChange: (e: { data: number }) => { if (live) setRate(e.data); } } });   // 유튜브 메뉴에서 바꿔도 버튼이 따라간다
    }).catch(() => { if (live) setState('failed'); });
    const tick = setInterval(() => {
      const now = player.current?.getCurrentTime?.() ?? 0;
      // 재생 막대로 구간 밖으로 옮기면 경기를 이어 보려는 것이니 더는 멈추지 않는다.
      if (Math.abs(now - before) > 2 && (now < from.current - 3 || now > to.current + 1)) to.current = Infinity;
      if (passedEnd(before, now, to.current)) end.current();
      before = now;
    }, 200);
    return () => { live = false; clearTimeout(late); clearInterval(tick); try { player.current?.destroy(); } catch { /* 이미 사라진 재생기 */ } player.current = null; };
  }, [video]);

  const arm = useCallback((begin: number, until: number) => { from.current = begin; to.current = until; }, []);
  const play = useCallback((begin: number, until: number) => { from.current = begin; to.current = until; if (!player.current) { asked.current = true; return; } player.current.seekTo(begin, true); player.current.playVideo(); }, []);
  const pause = useCallback(() => { asked.current = false; player.current?.pauseVideo(); }, []);
  /** 보던 자리에서 멈추고 잇는다. */
  const toggle = useCallback(() => { const p = player.current; if (p) { if ([1, 3].includes(p.getPlayerState())) p.pauseVideo(); else p.playVideo(); } }, []);
  /** 영상 길이(초). 아직 모르면 0. */
  const length = useCallback(() => Math.floor(player.current?.getDuration?.() ?? 0), []);
  /** 피드백을 적는 동안 멈춘다. 보던 시각과, 틀고 있었으면 이어서 트는 함수를 돌려준다. */
  const hold = useCallback(() => {
    const p = player.current, on = p ? [1, 3].includes(p.getPlayerState()) : false;
    if (on) p?.pauseVideo();
    return { now: p?.getCurrentTime() ?? 0, length: length(), resume: () => { if (on && player.current === p) p?.playVideo(); } };
  }, []);
  const speed = useCallback((r: number) => { setRate(r); player.current?.setPlaybackRate(r); }, []);
  return { box, state, rate, arm, play, pause, toggle, hold, length, speed };
}
