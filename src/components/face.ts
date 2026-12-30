// src/components/face.ts — 선수 표시. 등번호가 적힌 동그라미이고 색은 포지션을 따른다(2026-12-30, 도트 아바타를 대신한다).
// 화면(React)·피치(문자열)·공유 이미지(캔버스)가 같은 색을 쓰도록 여기 한 곳에 둔다.
import type { Player } from '../lib/types.ts';

export type FaceKind = 'gk' | 'df' | 'mf' | 'fw' | 'none';
export const faceKind = (pos: Player['pos'] | undefined): FaceKind => (pos ? (pos.toLowerCase() as FaceKind) : 'none');
/** 공유 이미지용 고정 색 [바탕, 글자]. 화면은 app.css 의 .face-* 가 같은 계열 토큰을 쓴다. */
export const FACE_COLOR: Record<FaceKind, [string, string]> = {
  gk: ['#fae19e', '#453a1c'], df: ['#b9d7ff', '#0b2f5c'], mf: ['#bce0bb', '#0f3d12'], fw: ['#ffc4be', '#5f1210'], none: ['#e2e2e2', '#303030'],
};
/** 문자열로 그리는 자리(피치)용. 번호는 숫자뿐이라 이스케이프가 필요 없다. */
export const faceHtml = (p: Pick<Player, 'pos' | 'jersey'>): string => `<span class="face face-${faceKind(p.pos)}" aria-hidden="true">${Number(p.jersey)}</span>`;
