// 상단바 버튼·모달 글자 — 화면과 떨어뜨려 단위 테스트한다(tests/unit/shell-labels.test.mjs).
import type { Player } from '../../lib/types';

export const meLabel = (players: Pick<Player, 'num' | 'name'>[], me: number | null): string =>
  players.find((p) => p.num === me)?.name ?? '이름';
/** 이름 고르기 목록 순서 — 사람이 훑는 줄이라 보이는 번호(jersey) 순. 같으면 고유 번호 순. */
export const pickOrder = <T extends Pick<Player, 'num' | 'jersey'>>(players: T[]): T[] => [...players].sort((a, b) => a.jersey - b.jersey || a.num - b.num);
/** 카톡 프로필 이름으로 명단에서 한 명을 짚는다. 둘 이상이거나 이미 고른 이름이면 null(목록에서 고른다). */
export function guessPlayer(players: Pick<Player, 'num' | 'name'>[], taken: number[], nick: string): number | null {
  const n = nick.replace(/[^가-힣]/g, '');
  if (n.length < 2) return null;
  const full = players.filter((p) => n.includes(p.name));                       // 「김가람」 「김가람 FC」
  const hit = full.length ? full : players.filter((p) => p.name.length > 2 && p.name.slice(1) === n);   // 성을 뺀 「가람」
  return hit.length === 1 && !taken.includes(hit[0].num) ? hit[0].num : null;
}
