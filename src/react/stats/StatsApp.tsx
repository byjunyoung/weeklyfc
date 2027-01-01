// src/react/stats/StatsApp.tsx — 관리자 통계(2026-09-28 "누가 얼마나 접속했고 사용자 현황 파악"). 관리자만.
// 위: 요약 숫자 넷. 가운데: 날짜별 막대 둘(방문 기기 · 대결 판수) — 단위가 달라 한 차트에 겹치지 않는다.
// 아래: 선수별 표(계정 연결·최근 활동·방문·대결)와 아직 계정을 안 붙인 선수.
// 방문 기록은 2026-09-28 부터 쌓인다 — 로그인 안 한 방문은 기기 수로만 잡히고 누구인지 모른다.
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Table, type TableColumn } from '@astryxdesign/core/Table';
import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { AdminTag } from '../admin';
import { fetchAdminStats, type AdminStats, type StatDay, type StatPerson } from '../../lib/api';
import { ACTIVITY_KO, ago, kpis, lastActive, PERIODS } from '../../lib/adminStats';
import { href } from '../../lib/url';
import ThemeRoot from '../ThemeRoot';
import { Loading, Section, Seg } from '../ui';
import { useAdmin } from '../useAdmin';

const H = 160, PAD = { l: 30, r: 8, t: 10, b: 22 };
const md = (day: string) => { const [, m, d] = day.split('-').map(Number); return `${m}/${d}`; };

/** 막대 하나짜리 날짜별 차트. 대면 그날 숫자(와 보조 숫자)를 아래 한 줄에. */
function Bars({ days, value, sub, label }: { days: StatDay[]; value: (d: StatDay) => number; sub: (d: StatDay) => string; label: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [W, setW] = useState(600);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(260, Math.round(el.clientWidth))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const vals = days.map(value);
  const max = Math.max(1, ...vals);
  const step = (W - PAD.l - PAD.r) / Math.max(1, days.length);
  const bw = Math.max(2, step - 2);   // 막대 사이 2px
  const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const b = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const i = Math.floor(((e.clientX - b.left) / b.width * W - PAD.l) / step);
    setHover(i >= 0 && i < days.length ? i : null);
  };
  const h = hover != null ? days[hover] : days[days.length - 1];
  return (
    <div className="st-chart" ref={boxRef}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label} 최근 ${days.length}일`}
        onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setHover(null)}>
        {[max, Math.round(max / 2), 0].map((t) => (
          <g key={t}><line x1={PAD.l} x2={W - PAD.r} y1={y(t)} y2={y(t)} className="sh-grid" /><text x={PAD.l - 5} y={y(t) + 4} textAnchor="end" className="sh-axis">{t}</text></g>
        ))}
        {days.map((d, i) => {
          const v = vals[i];
          const top = y(v);
          return <rect key={d.day} x={PAD.l + i * step + 1} y={top} width={bw} height={Math.max(0, H - PAD.b - top)} className={`st-bar${hover === i ? ' is-on' : ''}`} rx={2} />;
        })}
        {days.length > 0 && <text x={PAD.l} y={H - 6} className="sh-axis">{md(days[0].day)}</text>}
        {days.length > 0 && <text x={W - PAD.r} y={H - 6} textAnchor="end" className="sh-axis">{md(days[days.length - 1].day)}</text>}
      </svg>
      <p className="sh-tip">{h ? <><b>{value(h)}</b> {label} · {md(h.day)}{sub(h) ? ` · ${sub(h)}` : ''}</> : null}</p>
    </div>
  );
}

function Stats() {
  const admin = useAdmin();
  const [s, setS] = useState<AdminStats | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // 기간 필터(2026-09-29 "기간 필터는 상단에") — 기본 7일. 표·요약·막대 전부 이 기간을 따른다.
  const [period, setPeriod] = useState<string>('7일');
  const days = PERIODS.find((p) => p.label === period)?.days ?? 7;
  const load = () => { setErr(null); fetchAdminStats(days).then((x) => { setS(x); setNow(Date.now()); }).catch((e) => setErr((e as Error).message)); };
  useEffect(() => { if (admin) load(); }, [admin, period]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!admin) return <EmptyState title="관리자만 볼 수 있습니다" />;
  if (err) return <EmptyState title="통계를 불러오지 못했습니다" description={err} actions={<Button label="다시 시도" size="lg" onClick={load} />} />;
  if (!s) return <Loading />;

  const k = kpis(s);
  const people = [...s.people].sort((a, b) => (Date.parse(lastActive(b) ?? '0') || 0) - (Date.parse(lastActive(a) ?? '0') || 0) || a.num - b.num);
  const cols: TableColumn<StatPerson & Record<string, unknown>>[] = [
    { key: 'name', header: '선수', renderCell: (p) => <a href={href(`/squad/${p.num}/`)}>{p.name}</a> },
    { key: 'act', header: '최근', renderCell: (p) => (lastActive(p) ? ago(lastActive(p), now) : ACTIVITY_KO.none) },
    { key: 'claimedAt', header: '계정', renderCell: (p) => (p.claimedAt ? '연결' : <span className="muted">미연결</span>) },
    { key: 'visitDays', header: '방문일', align: 'end' },
    { key: 'duels', header: '대결', align: 'end' },
  ];

  return (
    <div className="stack">
      <AdminTag />
      <Seg label="기간" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p.label, label: p.label }))} />
      <dl className="kpis panel">
        <div><dt>방문 기기</dt><dd>{k.devices}</dd></div>
        <div><dt>접속 팀원</dt><dd>{k.members}</dd></div>
        <div><dt>대결</dt><dd>{k.duels}</dd></div>
        <div><dt>계정 연결</dt><dd>{k.claimed}<span className="muted">/{k.total}</span></dd></div>
      </dl>
      <Section title="날짜별 방문"><Bars days={s.days} value={(d) => d.devices} label="기기" sub={(d) => `팀원 ${d.members}, 페이지뷰 ${d.views}`} /></Section>
      <Section title="날짜별 대결"><Bars days={s.days} value={(d) => d.duels} label="판" sub={() => ''} /></Section>
      <Section title="선수별 현황">
        <div className="scroll-x"><Table data={people as Array<StatPerson & Record<string, unknown>>} columns={cols} idKey="num" density="compact" /></div>
        <p className="muted">로그인하지 않은 방문은 기기 수로만 잡힙니다. 폰과 PC로 들어오면 둘로 셉니다.</p>
      </Section>
    </div>
  );
}

export default function StatsApp() {
  return <ThemeRoot><Stats /></ThemeRoot>;
}
