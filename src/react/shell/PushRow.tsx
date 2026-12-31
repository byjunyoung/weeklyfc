// 알림 창 아래의 폰 알림 켜기. 지금 브라우저에서 안 되면 되는 방법을 적는다.
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { pushOff, pushOn, pushState, type PushState } from '../../lib/push';

const HOW: Partial<Record<PushState, string>> = {
  none: '이 브라우저는 폰 알림을 지원하지 않습니다.',
  install: '아이폰은 사파리 공유 버튼에서 「홈 화면에 추가」를 누르고, 새로 생긴 아이콘으로 열면 폰 알림을 켤 수 있습니다.',
  inapp: '폰 알림은 사파리나 크롬으로 열어야 켤 수 있습니다.',
  blocked: '이 기기에서 알림이 막혀 있습니다. 기기 설정에서 WEEKLY FC 알림을 허용해 주세요.',
  off: '새 알림을 이 기기로 받습니다. 밤 10시부터 아침 8시까지는 보내지 않습니다.',
  on: '이 기기로 새 알림을 받고 있습니다.',
};

export default function PushRow() {
  const [s, setS] = useState<PushState>('hidden');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { pushState().then(setS).catch(() => setS('off')); }, []);
  if (s === 'hidden') return null;
  const run = async (fn: () => Promise<PushState>) => {
    setBusy(true); setErr('');
    try { setS(await fn()); } catch { setErr('알림 설정을 바꾸지 못했습니다. 잠시 뒤 다시 눌러 주세요.'); } finally { setBusy(false); }
  };
  return (
    <div className="stack-sm" id="push-row">
      <h3>폰 알림</h3>
      <p className="muted">{HOW[s]}</p>
      {s === 'off' && <Button label="알림 켜기" id="push-on" variant="primary" size="lg" isLoading={busy} onClick={() => run(pushOn)} />}
      {s === 'on' && <Button label="알림 끄기" id="push-off" size="lg" isLoading={busy} onClick={() => run(pushOff)} />}
      {err && <p className="err" role="alert">{err}</p>}
    </div>
  );
}
