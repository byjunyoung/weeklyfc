// 내 알림과 안 읽은 피드백 수. 상단바와 본문이 따로 붙어도 한 화면에서 한 번만 읽는다.
import { useEffect, useState } from 'react';
import { fetchNotices, type Notices } from '../lib/api';
import { useMe } from './useMe';

const NONE: Notices = { list: [], fresh: {}, mail: false, mailTo: '' };
let kept: { num: number; got: Promise<Notices> } | null = null;

export function useNotices(): Notices {
  const num = useMe();
  const [n, setN] = useState(NONE);
  useEffect(() => {
    let live = true;
    setN(NONE);
    if (num == null) { kept = null; return; }
    if (kept?.num !== num) kept = { num, got: fetchNotices().catch(() => NONE) };   // 못 읽으면 표시만 없다
    kept.got.then((r) => { if (live) setN(r); });
    return () => { live = false; };
  }, [num]);
  return n;
}
