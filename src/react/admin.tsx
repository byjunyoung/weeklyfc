// 관리자에게만 보이는 것의 표시(2027-01-01). 버튼은 노란 바탕과 방패, 칸은 「관리자」 표. 새 관리자 기능도 여기 것을 쓴다.
import { Button, type ButtonProps } from '@astryxdesign/core/Button';
import { useData } from './useData';
import { useMeInfo } from './useMe';

export const AdmIcon = () => <svg className="adm-i" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 1 2.5 3v4.4c0 3.3 2.2 6.2 5.5 7.6 3.3-1.4 5.5-4.3 5.5-7.6V3L8 1Z" /></svg>;
export const AdminTag = () => <span className="adm-tag"><AdmIcon />관리자</span>;
export const AdminButton = (p: Omit<ButtonProps, 'variant' | 'icon' | 'className'>) => <Button {...p} icon={<AdmIcon />} className="adm" />;

/** 이 사람이 쓴 글을 내가 고칠 수 있는 까닭이 관리자라서인지. 내가 쓴 글이면 아니다. */
export function useAdminOver(): (by: string) => boolean {
  const me = useMeInfo();
  const { data } = useData();
  const mine = data?.players.find((p) => p.num === me.num)?.name;
  return (by) => !!me.admin && !!data && by !== mine;
}
