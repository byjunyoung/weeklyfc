// 이 기기만 기억하는 값 — 공지의 시간·구장, 정산 계좌, 단톡방 별명. 서버로 보내지 않는다.
import type { Alias } from '../../lib/kakao';
const KEY = 'wfc_kakao_v1';
type Box = { time?: string; place?: string; account?: string; alias?: Alias };
const read = (): Box => { try { return (JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {}) as Box; } catch { return {}; } };
const write = (b: Box): void => { try { localStorage.setItem(KEY, JSON.stringify(b)); } catch { /* 못 적어도 글은 만든다 */ } };
export const recall = (k: 'time' | 'place' | 'account'): string => read()[k] ?? '';
export const remember = (k: 'time' | 'place' | 'account', v: string): void => write({ ...read(), [k]: v });
export const aliases = (): Alias => read().alias ?? {};
export const addAliases = (a: Alias): void => { const b = read(); write({ ...b, alias: { ...b.alias, ...a } }); };
