// 안내 「벌금과 비용」의 모임 통장. 번호는 서버가 팀원에게만 보낸다.
import { useEffect, useState } from 'react';
import { teamAccount } from '../../lib/api';
import { BANK_CONTACT } from '../../lib/rules';
import { useMeInfo } from '../useMe';

export default function GuideBank() {
  const me = useMeInfo();
  const [got, setGot] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setGot(null);
    if (me.login) teamAccount().then((v) => { if (on) setGot(v); }, () => { if (on) setGot(''); });
    return () => { on = false; };
  }, [me.login, me.num]);
  // 로그인만 하고 이름을 안 고른 계정에도 빈 값이 온다.
  const text = !me.login ? '로그인한 팀원에게만 보입니다' : got == null ? '불러오는 중' : got || '팀원에게만 보입니다';
  return <ul><li>모임 통장: {text} · 초대 문의: {BANK_CONTACT}</li></ul>;
}
