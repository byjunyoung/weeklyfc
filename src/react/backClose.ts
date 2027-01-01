// 뒤로 가기로 창만 닫는다. 창이 뜨면 방문 기록을 하나 얹고, 창을 닫으면 그 기록을 도로 걷는다.
import { useEffect, useRef } from 'react';

type Layer = { close: () => void; locked: () => boolean };
const layers: Layer[] = [];          // 떠 있는 창, 아래에서 위로
const covers: (() => void)[] = [];   // 창 위의 확인 창. 기록은 얹지 않고, 뒤로 가면 이것부터 닫는다
let depth = 0;        // 지금 기록에 얹힌 수
let moving = false;   // 우리가 부른 이동을 기다리는 중
let ready = false;

const here = () => Number(history.state?.layer) || 0;
const move = (by: number) => { moving = true; history.go(by); };

/** 떠 있는 창의 수와 기록을 맞춘다. 한 번에 닫고 여는 일이 겹쳐도 한 번만 움직인다. */
function sync() {
  if (moving) return;
  while (depth < layers.length) {
    history.scrollRestoration = 'manual';   // 기록을 걷을 때 브라우저가 스크롤을 옮기지 않게 한다
    history.pushState({ ...history.state, layer: ++depth }, '');
  }
  if (depth > layers.length) { const by = layers.length - depth; depth = layers.length; move(by); }
}
const later = (ms = 0) => { setTimeout(sync, ms); };

function onPop() {
  const at = here();
  if (!at) history.scrollRestoration = 'auto';
  if (moving) { moving = false; depth = at; sync(); return; }
  if (at > depth) { move(depth - at); return; }   // 앞으로 가기로 닫은 창의 기록에 왔다
  if (at === depth) return;
  depth = at;
  const cover = covers.at(-1);
  if (cover) cover();
  else for (const l of layers.slice(at).reverse()) { if (l.locked()) break; l.close(); }
  later(100);   // 저장 중이라 안 닫힌 창이 있으면 기록을 다시 얹는다
}

function start() {
  if (ready) return;
  ready = true;
  depth = here();   // 창을 띄운 채 새로 고쳤으면 기록만 남아 있다
  window.addEventListener('popstate', onPop);
  later();
}

/** 이 창이 떠 있는 동안 뒤로 가기는 이 창을 닫는다. */
export function useBackClose(isOpen: boolean, close: () => void, locked = false) {
  const now = useRef({ close, locked });
  now.current = { close, locked };
  useEffect(() => {
    start();
    if (!isOpen) return;
    const me: Layer = { close: () => now.current.close(), locked: () => now.current.locked };
    layers.push(me); later();
    return () => { layers.splice(layers.indexOf(me), 1); later(); };
  }, [isOpen]);
}

/** 창 위에 뜨는 확인 창. 확인 뒤 바로 다른 화면으로 가는 일이 있어 기록을 건드리지 않는다. */
export function useBackCover(isOpen: boolean, close: () => void) {
  const now = useRef(close);
  now.current = close;
  useEffect(() => {
    if (!isOpen) return;
    const me = () => now.current();
    covers.push(me);
    return () => { covers.splice(covers.indexOf(me), 1); };
  }, [isOpen]);
}
