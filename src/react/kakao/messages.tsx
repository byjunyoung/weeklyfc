// 경기 하나에서 단톡방에 올리는 글의 목록. 새 글은 창을 하나 만들고 여기에 한 줄을 더하면 경기 화면에 버튼이 생긴다.
import type { ComponentType } from 'react';
import { videoText } from '../../lib/kakao';
import { isVideoUrl } from '../../lib/matches';
import type { Data, Match } from '../../lib/types';
import { href } from '../../lib/url';
import CopySheet from './CopySheet';
import NoticeSheet from './NoticeSheet';
import SettleSheet from './SettleSheet';

export type SheetProps = { open: boolean; onClose: () => void; m: Match; data: Data };
export type Message = { key: string; label: string; primary?: boolean; show: (x: { m: Match; admin: boolean; today: string }) => boolean; Sheet: ComponentType<SheetProps> };

const VideoSheet = ({ open, onClose, m }: SheetProps) =>
  <CopySheet title="영상 공유" open={open} onClose={onClose} text={open ? videoText(m, location.origin + href(`/matches/scenes/?id=${m.id}`)) : ''} />;

export const MESSAGES: Message[] = [
  { key: 'notice', label: '경기 공지', primary: true, show: ({ m, admin, today }) => admin && m.date >= today, Sheet: NoticeSheet },
  { key: 'settle', label: '정산', show: ({ m, today }) => m.date <= today && m.lineup.length > 0, Sheet: SettleSheet },
  { key: 'video', label: '영상 공유', show: ({ m }) => isVideoUrl(m.video), Sheet: VideoSheet },
];
/** 이 글의 창이 열린 채로 경기 화면을 여는 주소. */
export const messageLink = (id: number, key: string): string => `/matches/scenes/?id=${id}&talk=${key}`;
