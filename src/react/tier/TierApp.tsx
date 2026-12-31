// src/react/tier/TierApp.tsx — 티어 게임(2026-09-24). 위는 지금 숫자로 나눈 S~D 티어표, 대결을 시작하면
// "누가 더 ○○?" 두 선수 중 하나를 고르고, 고르는 즉시 서버가 두 숫자를 옮긴다(설계 §2·§3).
// 선수 페이지의 "티어 게임에서 바꾸기"는 ?num=N 으로 들어와 그 선수가 낀 대결부터(항목마다 한 판) 낸다.
import { Button } from '@astryxdesign/core/Button';
import { Collapsible } from '@astryxdesign/core/Collapsible';
import { useEffect, useRef, useState } from 'react';
import { vote } from '../../lib/api';
import { ovr, STAT_KO } from '../../lib/stats';
import { pairKey, pickPair, QUESTION, rivalPairs, tierRows, tierRules, type TierKey } from '../../lib/tier';
import { STAT_KEYS, type Placing, type Player, type StatKey } from '../../lib/types';
import { href } from '../../lib/url';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section, Seg, useNotify } from '../ui';
import { useData } from '../useData';
import { useMeInfo } from '../useMe';
import TierShareModal from './TierShareModal';

const KEYS: Array<{ value: TierKey; label: string }> = [
  { value: 'ovr', label: '종합' }, ...STAT_KEYS.map((k) => ({ value: k as TierKey, label: STAT_KO[k] })),
];

function Board({ players, tierKey }: { players: Player[]; tierKey: TierKey }) {
  return (
    <div className="tier-board">
      {tierRows(players, tierKey).map((row) => (
        <div className="tier-row" key={row.tier}>
          <b className={`tier-badge tier-${row.tier}`}>{row.tier}</b>
          <div className="tier-people">
            {row.players.length ? row.players.map((p) => (
              <a className="tier-p" key={p.num} href={href(`/squad/${p.num}/`)}>
                <Face p={p} />
                <span className="tier-name">{p.name}</span>
              </a>
            )) : <span className="muted">없음</span>}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 배치 중(2026-11-02) — 능력치가 아직 없는 선수. 팀원 판정이 기준 인원만큼 모여야 티어표에 들어온다. */
function Pending({ players, placing, me, placed }: { players: Player[]; placing: Placing; me: number | null; placed: number[] }) {
  const pending = players.filter((p) => ovr(p) === 0);
  if (!pending.length) return null;
  return (
    <Section title="배치가 필요한 선수">
      <p className="muted">능력치가 아직 없는 선수입니다. 팀원 {placing.need}명이 판정하면 항목마다 가운데 값으로 정해지고 티어표에 들어옵니다.</p>
      <ul className="rows">
        {pending.map((p) => {
          const n = placing.count[p.num] ?? 0;
          const note = p.num === me ? '본인' : placed.includes(p.num) ? '판정함' : '배치';
          return (
            <li key={p.num}>
              <a className="row" href={href(p.num === me ? `/squad/${p.num}/` : `/squad/place/?num=${p.num}`)}>
                <Face p={p} /><b>{p.name}</b><span className="muted">{n}/{placing.need}명</span><span className="row-end">{note}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

type Pair = { a: Player; b: Player; field: StatKey };
/** 서버와 같은 제한(본인인증 2026-09-24) — 하루 30판, 같은 선수는 하루 3번. 화면은 미리 걸러 내고 서버가 최종 판정한다. */
const DAILY = 30;
const PER_PLAYER = 3;
type Flash = Record<number, number>; // 번호 → 변화량(+2 / −2)

function Duel({ players, used, today, focus, onExit }: { players: Player[]; used: Record<string, number>; today: number; focus: number | null; onExit: () => void }) {
  const notify = useNotify();
  const seen = useRef<Record<number, number>>({});
  const recent = useRef<string[]>([]);
  const queue = useRef<StatKey[]>([]);
  const focusLeft = useRef<StatKey[]>(focus != null ? [...STAT_KEYS] : []);
  // 오늘 3번 찬 선수는 짝에서 뺀다 — 눌러 봐야 서버가 거절할 판을 내지 않는다.
  const open = players.filter((p) => (used[p.num] ?? 0) < PER_PLAYER);
  const playersRef = useRef(open);
  playersRef.current = open;
  const [pair, setPair] = useState<Pair | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<Flash | null>(null);

  const nextField = (): { field: StatKey; withFocus: boolean } => {
    if (focusLeft.current.length) return { field: focusLeft.current.shift()!, withFocus: true };
    if (!queue.current.length) queue.current = [...STAT_KEYS].sort(() => Math.random() - 0.5);
    return { field: queue.current.shift()!, withFocus: false };
  };
  const next = (): void => {
    const { field, withFocus } = nextField();
    const p = pickPair(playersRef.current, { field, seen: seen.current, recent: recent.current, rand: Math.random, focus: withFocus ? focus : null, rivals: rivalPairs(playersRef.current) });
    setFlash(null);
    setPair(p);
    if (!p) return;
    seen.current[p.a.num] = (seen.current[p.a.num] ?? 0) + 1;
    seen.current[p.b.num] = (seen.current[p.b.num] ?? 0) + 1;
    recent.current = [pairKey(p.a.num, p.b.num), ...recent.current].slice(0, 6);
  };
  useEffect(() => { next(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function pick(win: Player, lose: Player): Promise<void> {
    if (!pair || busy) return;
    setBusy(true);
    try {
      const r = await vote(pair.field, win.num, lose.num);
      setFlash({ [r.win.num]: r.win.after - r.win.before, [r.lose.num]: r.lose.after - r.lose.before });
      setTimeout(() => { next(); setBusy(false); }, 700);
    } catch (e) {
      notify.error((e as Error).message);
      setBusy(false);
    }
  }

  if (today >= DAILY || !pair) {
    return (
      <section className="panel duel">
        <h2 className="duel-q">{today >= DAILY ? '오늘 대결은 여기까지' : '오늘 판정할 선수가 부족합니다'}</h2>
        <p className="muted">{today >= DAILY ? `하루 ${DAILY}판까지 할 수 있습니다. 내일 또 해 주세요.` : `같은 선수는 하루 ${PER_PLAYER}번까지입니다.`}</p>
        <Button label="티어표" size="lg" onClick={onExit} />
      </section>
    );
  }
  const side = (p: Player, other: Player) => {
    const d = flash?.[p.num];
    return (
      <button type="button" className={`duel-pick${d != null ? (d > 0 ? ' is-up' : d < 0 ? ' is-down' : '') : ''}`}
        aria-disabled={busy} onClick={() => pick(p, other)}>
        <Face p={p} size={72} />
        <b className="duel-name">{p.name}</b>
        <span className="duel-delta" aria-live="polite">{d == null ? '' : d > 0 ? `+${d}` : d < 0 ? `−${-d}` : '±0'}</span>
      </button>
    );
  };
  return (
    <section className="panel duel">
      <p className="muted">오늘 {today}/{DAILY}판{rivalPairs(players).get(pair.a.num) === pair.b.num ? ' · 라이벌전' : ''}</p>
      <h2 className="duel-q">{QUESTION[pair.field]}</h2>
      <div className="duel-arena">{side(pair.a, pair.b)}{side(pair.b, pair.a)}</div>
      <div className="duel-foot">
        <Button label="종료" variant="ghost" size="lg" onClick={onExit} />
        <Button label="모름" size="lg" isDisabled={busy} onClick={next} />
      </div>
    </section>
  );
}

function Tier() {
  const { data } = useData();
  const me = useMeInfo();
  const [tierKey, setTierKey] = useState<TierKey>('ovr');
  const [playing, setPlaying] = useState(false);
  const [focus, setFocus] = useState<number | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  // ?play=1 은 홈의 [대결 시작], ?num=N 으로 들어오면 바로 대결로 — 선수 페이지에서 "바꾸러" 온 사람이다.
  useEffect(() => {
    const q = new URLSearchParams(location.search);
    if (q.has('play')) setPlaying(true);
    const n = Number(q.get('num'));
    if (Number.isInteger(n) && n > 0) { setFocus(n); setPlaying(true); }
  }, []);

  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;
  const players = data.players;
  const focusName = focus != null ? players.find((p) => p.num === focus)?.name : undefined;

  return (
    <div className="stack">
      {!playing && (
        <div className="bar">
          <Button label="대결 시작" variant="primary" size="lg" onClick={() => { setFocus(null); setPlaying(true); }} />
          <Button label="이미지 공유" size="lg" onClick={() => setShareOpen(true)} />
        </div>
      )}
      {playing && !me.num && (
        <section className="panel duel">
          <h2 className="duel-q">{me.login ? '먼저 내 이름을 골라 주세요' : '로그인이 필요합니다'}</h2>
          <p className="muted">대결은 로그인한 팀원만 할 수 있습니다. 남을 판정한 기록은 관리자만 보고, 내가 낀 대결의 판정은 「본인 판정」으로 모두에게 보입니다.</p>
          <div className="duel-foot">
            <Button label="티어표" variant="ghost" size="lg" onClick={() => setPlaying(false)} />
            <Button label={me.login ? '이름 선택' : '로그인'} variant="primary" size="lg" onClick={() => window.dispatchEvent(new Event('wfc:open-me'))} />
          </div>
        </section>
      )}
      {playing && !!me.num && (
        <>
          {focusName && <p className="muted">{focusName} 선수가 낀 대결부터 나옵니다.</p>}
          <Duel players={players} used={me.todayBy ?? {}} today={me.today ?? 0} focus={focus} onExit={() => { setPlaying(false); setFocus(null); }} />
        </>
      )}
      <Section title="티어표">
        <Seg label="티어 기준" value={tierKey} onChange={setTierKey} options={KEYS} />
        <Board players={players} tierKey={tierKey} />
      </Section>
      <Pending players={players} placing={data.placing ?? { need: 3, count: {} }} me={me.num ?? null} placed={me.placed ?? []} />
      <section className="panel">
        <Collapsible trigger="티어 대결 기준" defaultIsOpen={false}>
          <dl className="kv">
            {tierRules({ daily: DAILY, perPlayer: PER_PLAYER, placeNeed: data.placing?.need ?? 3 }).map((r) => (
              <div key={r.label}><dt>{r.label}</dt><dd>{r.text}</dd></div>
            ))}
          </dl>
        </Collapsible>
      </section>
      <TierShareModal open={shareOpen} onClose={() => setShareOpen(false)} players={players} tierKey={tierKey} />
    </div>
  );
}

export default function TierApp() {
  return <ThemeRoot><Tier /></ThemeRoot>;
}
