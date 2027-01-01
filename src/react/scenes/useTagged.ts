// 태그한 사람 = 아래에서 고른 사람 + 글에서 @로 태그한 사람. 어느 쪽에서 바꿔도 둘이 어긋나지 않게 한다.
import { tagsIn, untag } from '../../lib/mention';
import type { Player } from '../../lib/types';

export const TAG_HELP = '@이름을 쓰면 그 선수에게 알림이 갑니다.';
export function useTagged(text: string, setText: (v: string) => void, who: number[], setWho: (v: number[]) => void, players: Player[]) {
  const tags = tagsIn(text, players).nums;
  const value = [...new Set([...who, ...tags])];
  const set = (next: number[]) => {
    const off = tags.filter((n) => !next.includes(n));
    if (off.length) setText(off.reduce((t, n) => untag(t, n, players), text));
    setWho(next.filter((n) => who.includes(n) || !tags.includes(n)));
  };
  return { value, set };
}
