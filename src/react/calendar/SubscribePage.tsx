// 캘린더 구독 화면(/calendar/?k=키) — 카톡에서 바깥 브라우저로 나왔거나 애플 기기가 아닐 때 온다. 로그인 없이 키만으로 연다.
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useState } from 'react';
import { feedUrl, openUrl } from '../../lib/calendar';
import ThemeRoot from '../ThemeRoot';
import { Section, useNotify } from '../ui';

function Page() {
  const notify = useNotify();
  const [key, setKey] = useState<string | null>(null);
  useEffect(() => { setKey(new URLSearchParams(location.search).get('k')?.match(/^[0-9a-f-]{36}$/)?.[0] ?? ''); }, []);
  if (key == null) return null;
  if (!key) return <Section title="캘린더 구독"><p className="muted">홈의 「캘린더 구독」을 눌러 들어와 주세요.</p></Section>;
  const onCopy = () => navigator.clipboard.writeText(feedUrl(key)).then(() => notify.ok('주소를 복사했습니다'), () => notify.error('복사하지 못했습니다'));
  return (
    <Section title="캘린더 구독">
      <p className="muted">한 번 구독하면 경기 날짜, 시간, 구장이 내 캘린더에 자동으로 들어옵니다.</p>
      <Button label="캘린더 구독" variant="primary" size="lg" href={openUrl(key, navigator.userAgent)} />
      <Button label="주소 복사" size="lg" onClick={onCopy} />
      <p className="muted">구독이 안 열리면 주소를 복사해 PC 구글 캘린더의 「URL로 추가」에 넣어 주세요. 나만의 주소이니 다른 사람에게 보내지 않습니다.</p>
    </Section>
  );
}
export default function SubscribePage() { return <ThemeRoot><Page /></ThemeRoot>; }
