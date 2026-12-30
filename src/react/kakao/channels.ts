// 글을 단톡방으로 내보내는 통로. 카카오톡 공유나 봇이 생기면 여기에 한 줄을 더한다 — 화면은 고칠 것이 없다.
/** ready: 이 기기에서 쓸 수 있나. send: 보냈으면 알릴 말, 사용자가 그만뒀으면 null. 실패는 throw. */
export type Channel = { key: string; label: string; primary?: boolean; ready: () => boolean; send: (text: string) => Promise<string | null> };

/** 카톡 인앱처럼 클립보드가 막힌 곳에서는 옛 방식으로 한 번 더 해 본다. */
async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 아래로 */ }
  const el = document.createElement('textarea');
  el.value = text; el.style.cssText = 'position:fixed;opacity:0;font-size:16px';
  (document.querySelector('dialog[open]') ?? document.body).append(el);
  el.select(); el.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  el.remove();
  return ok;
}

export const CHANNELS: Channel[] = [
  {
    key: 'share', label: '공유',
    // 카톡 안에서 연 화면은 공유 창이 제대로 안 떠서 복사만 둔다
    ready: () => typeof navigator.share === 'function' && navigator.maxTouchPoints > 0 && !/KAKAOTALK/i.test(navigator.userAgent),
    send: async (text) => {
      try { await navigator.share({ text }); return '공유했습니다'; } catch (e) {
        if ((e as Error).name === 'AbortError') return null;
        throw new Error('공유 창을 열지 못했습니다. 복사를 눌러 주세요');
      }
    },
  },
  {
    key: 'copy', label: '복사', primary: true, ready: () => true,
    send: async (text) => {
      if (!(await copyText(text))) throw new Error('복사하지 못했습니다. 글을 길게 눌러 복사해 주세요');
      return '복사했습니다. 단톡방에 붙여 넣으세요';
    },
  },
];
