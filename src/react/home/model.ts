// src/react/home/model.ts — 홈 계산. 화면(HomeApp)과 떨어뜨려 단위 테스트한다.
import { rotationFor } from '../../lib/rotation.ts';
import type { Data, RotationRow } from '../../lib/types.ts';

/** 다음 달. 12월 다음은 다음 해 1월. */
export const nextMonthOf = (y: number, mo: number): { y: number; mo: number } => (mo >= 12 ? { y: y + 1, mo: 1 } : { y, mo: mo + 1 });

/** 이번 달과 다음 달 봉사 당번. 저장된 값이 있으면 그 값이 먼저다. */
export function dutyMonths(data: Pick<Data, 'players' | 'rotation'>, now: Date): RotationRow[] {
  const y = now.getFullYear(), mo = now.getMonth() + 1, n = nextMonthOf(y, mo);
  return [rotationFor(data.players, data.rotation, y, mo, now), rotationFor(data.players, data.rotation, n.y, n.mo, now)];
}
