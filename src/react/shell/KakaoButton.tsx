// 카카오 로그인 버튼. 끝나면 보던 화면으로 돌아온다. 색과 심볼은 카카오가 정한 그대로다.
export default function KakaoButton({ id, busy, onClick }: { id?: string; busy: boolean; onClick: () => void }) {
  return (
    <button type="button" className="kakao-btn" id={id} disabled={busy} onClick={onClick}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#000" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.2 4.7 6.6l-1 3.6c-.1.4.3.7.6.5l4.3-2.8c.5 0 .9.1 1.4.1 5.5 0 10-3.5 10-8S17.5 3 12 3z" /></svg>
      카카오 로그인
    </button>
  );
}
