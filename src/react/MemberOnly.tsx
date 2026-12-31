// 이름을 고른 팀원에게만 보이는 화면 자리. 가리는 일은 서버가 하고(get_all 의 limited), 여기는 안내만 한다.
import { Button } from '@astryxdesign/core/Button';
import { Section } from './ui';
import { useMeInfo } from './useMe';

export default function MemberOnly() {
  const me = useMeInfo();
  return (
    <Section title="팀원 전용">
      <p className="muted">{me.login ? '명단에서 이름을 고르면 볼 수 있습니다.' : '로그인하면 볼 수 있습니다.'}</p>
      <div className="bar"><Button label={me.login ? '이름 선택' : '로그인'} variant="primary" size="lg" onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} /></div>
    </Section>
  );
}
