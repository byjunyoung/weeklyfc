// 메뉴 구성(2026-12-30 모바일 개편). 폰에서는 하단 탭, 넓은 화면에서는 상단 메뉴가 같은 목록을 그린다.
// 경로는 전부 base 없는 '/…/' 꼴이라 링크로 쓸 때 href() 를 씌운다. 화면을 모르는 순수 모듈이다.
export type SubItem = { to: string; label: string; also?: string[] };   // also = 이 항목이 켜지는 다른 경로 접두
export type NavItem = SubItem & { icon: 'home' | 'match' | 'squad' | 'guide'; sub?: SubItem[] };

export const NAV: NavItem[] = [
  { to: '/', label: '홈', icon: 'home' },
  { to: '/matches/', label: '경기', icon: 'match', sub: [
    { to: '/matches/', label: '지난 경기' },
    { to: '/matches/new/', label: '팀 짜기' },
    { to: '/lineup/', label: '라인업' },
  ] },
  // 명단과 티어는 한 메뉴다(2026-11-06 결정). 대결이 메인처럼 보이지 않게 명단이 첫 탭이다(2026-12-30).
  { to: '/squad/', label: '선수', icon: 'squad', sub: [
    { to: '/squad/', label: '명단' },
    { to: '/tier/', label: '티어', also: ['/squad/place/'] },
  ] },
  { to: '/guide/', label: '안내', icon: 'guide', sub: [
    { to: '/guide/', label: '가이드', also: ['/rules/'] },
    { to: '/tactics/', label: '전술' },
    { to: '/posts/', label: '공지' },
  ] },
];

/** 이 항목이 경로와 맞는 길이. 안 맞으면 0. 홈은 정확히 '/' 일 때만. */
const fit = (path: string, s: SubItem): number => Math.max(0, ...[s.to, ...(s.also ?? [])]
  .map((to) => ((to === '/' ? path === '/' : path.startsWith(to)) ? to.length : 0)));

/** 지금 경로에서 켜질 메뉴와 하위 탭. 가장 길게 맞는 것이 이긴다. 못 찾으면 둘 다 null(예: /stats/). */
export function activeNav(path: string): { top: NavItem | null; sub: SubItem | null } {
  let best = 0, top: NavItem | null = null, sub: SubItem | null = null;
  for (const n of NAV) {
    const own = fit(path, n);
    if (own > best) { best = own; top = n; sub = null; }
    for (const s of n.sub ?? []) {
      const v = fit(path, s);
      if (v >= best && v > 0) { best = v; top = n; sub = s; }
    }
  }
  return { top, sub };
}
