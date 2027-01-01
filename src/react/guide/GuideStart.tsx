// 안내 > 시작하기 「홈페이지」 칸 — 로그인 창을 여는 버튼, 이미 이름을 골랐다면 내 선수 페이지 링크.
import { Button } from '@astryxdesign/core/Button';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import { startView } from './model';

function Start() {
  const me = useMeInfo();
  const { data } = useData();
  const view = startView(me, data?.players.find((p) => p.num === me.num)?.jersey);
  if (view.kind === 'linked') {
    return <p>{view.text}. <a href={href(view.to)}>내 선수 페이지</a></p>;
  }
  return (
    <div className="stack-sm">
      <div className="bar"><Button label={view.button} variant="primary" size="lg" onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} /></div>
      <p className="muted">{view.hint}</p>
    </div>
  );
}

export default function GuideStart() {
  return <ThemeRoot><Start /></ThemeRoot>;
}
