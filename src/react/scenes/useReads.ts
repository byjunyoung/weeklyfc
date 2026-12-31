// 받은 피드백을 3초 보면 한 번 읽은 것으로 센다. 화면을 새로 열어야 다시 센다. 다른 탭을 보는 동안은 세지 않는다.
import { useEffect, useRef, useState } from 'react';
import { readScene } from '../../lib/api';
import type { Scene } from '../../lib/scenes';

const STAY = 3;
export function useReads(cur: Scene) {
  const done = useRef(new Set<number>());
  const [reads, setReads] = useState<Record<number, number>>({});
  const got = cur.myReads != null;
  useEffect(() => {
    if (!got || done.current.has(cur.id)) return;
    let sec = 0;
    const t = setInterval(() => {
      if (document.hidden || ++sec < STAY) return;
      clearInterval(t);
      done.current.add(cur.id);
      readScene(cur.id).then((n) => setReads((r) => ({ ...r, [cur.id]: n }))).catch(() => { done.current.delete(cur.id); });
    }, 1000);
    return () => clearInterval(t);
  }, [cur.id, got]);
  return (s: Scene): Scene => (reads[s.id] == null ? s : { ...s, myReads: reads[s.id] });
}
