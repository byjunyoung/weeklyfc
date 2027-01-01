// src/lib/rules.ts
export const FINE_TYPES = ['지각', '노쇼'] as const;
export const FINE_AMOUNT: Record<(typeof FINE_TYPES)[number], number> = { 지각: 30000, 노쇼: 50000 };
export const FINE_NOTE: Record<(typeof FINE_TYPES)[number], string> = { 지각: '시작 후 도착', 노쇼: '종료까지 미참' };
export const FINE_EXEMPT = '경기 시작 전 미리 공지하면 면제';
export const DUTY_PER_MONTH = 2;
export const MATCH_TIME = '토요일 오전 10–12시';
export const MATCH_MIN = 10;
/** 자주 가는 구장. 경기에는 이 밖의 구장도 이름을 직접 적어 넣는다. */
export const PLACES = ['모란공원', '위례공원', '광주다이나믹'];
// 자주 가는 구장의 네이버 지도 장소 번호(2027-01-01, 단톡방에 올라온 주소와 성남시 예약 사이트로 확인).
// 이름으로 찾으면 「광주다이나믹」은 전남 광주의 가게가, 「모란공원」은 묘지가 섞여 나온다.
const ON_MAP: Record<string, string> = { 모란공원: '1161529878', 위례공원: '1622698366', 광주다이나믹: '1963972785', 다이나믹: '1963972785' };
/** 구장의 네이버 지도 주소. 자주 가는 구장은 그 장소를 바로 열고, 처음 가는 구장은 적은 이름으로 찾는다. */
export const mapUrl = (place: string): string => {
  const name = place.trim(), id = ON_MAP[name.replace(/\s|풋살장$/g, '')];
  return `https://map.naver.com/p/${id ? `entry/place/${id}` : `search/${encodeURIComponent(name)}`}`;
};
/** 모임 통장 번호는 서버(settings.team_account)에 있고 팀원에게만 온다 — 공개 저장소에 적지 않는다. */
export const BANK_CONTACT = '김준영';
export const LINKS = { kakao: 'https://open.kakao.com/o/gQLPdm5f', youtube: 'https://www.youtube.com/@WEEKLYFC2020', instagram: 'https://www.instagram.com/weeklyfootballclub/' };
