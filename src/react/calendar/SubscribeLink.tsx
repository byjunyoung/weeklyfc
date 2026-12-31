// 「캘린더 구독」 링크 — 이름을 고른 팀원에게만 보인다. 홈의 다음 경기와 안내에 쓴다.
import { useEffect, useState } from 'react';
import { myCalendarKey } from '../../lib/api';
import { subscribeUrl } from '../../lib/calendar';
import { href } from '../../lib/url';
import { useMeInfo } from '../useMe';

export default function SubscribeLink() {
  const me = useMeInfo();
  const [to, setTo] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    setTo(null);
    if (me.num != null) myCalendarKey().then((k) => { if (live && k) setTo(subscribeUrl(k, navigator.userAgent, location.origin + href('/calendar/'))); }).catch(() => {});
    return () => { live = false; };
  }, [me.num]);
  return to ? <a href={to}>캘린더 구독</a> : null;
}
