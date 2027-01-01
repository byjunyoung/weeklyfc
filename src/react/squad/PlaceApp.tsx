// src/react/squad/PlaceApp.tsx — 새 선수 배치 대결(2026-09-28, 스펙 2026-09-28-admin-roster-design.md §3.2).
// 모양은 티어 게임 대결(.duel)을 그대로 빌리고, 밑은 lib/placement.ts 의 이분 탐색이다. 기존 선수 숫자는 움직이지 않는다.
// 여섯 항목이 끝나야 [저장]으로 한 번에 쓴다 — 중간에 나가면 아무것도 안 바뀐다.
// 2026-12-31: 처음 능력치는 본인이 정한다. 이 화면은 관리자가 로그인하지 않는 선수를 정하거나 다시 정할 때만 쓴다.
import { Button } from '@astryxdesign/core/Button';
import { useEffect, useMemo, useState } from 'react';
import { AdminTag } from '../admin';
import { placePlayer } from '../../lib/api';
import { tierByNum } from '../../lib/card';
import { answer, expectedSteps, ladder, pickOpponent, startSearch, type Answer, type Rung, type Search } from '../../lib/placement';
import { ovr, STAT_KO } from '../../lib/stats';
import { QUESTION } from '../../lib/tier';
import { STAT_KEYS, type Player, type StatKey } from '../../lib/types';
import { href } from '../../lib/url';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';

type Run = { rungs: Record<StatKey, Rung[]>; searches: Search[]; opp: Player | undefined };

function begin(players: Player[], p: Player): Run {
  const rungs = Object.fromEntries(STAT_KEYS.map((k) => [k, ladder(players, k, p.num)])) as Record<StatKey, Rung[]>;
  const first = startSearch(STAT_KEYS[0], rungs[STAT_KEYS[0]]);
  return advance({ rungs, searches: [first], opp: undefined }, p);
}
/** 끝난 항목은 넘기고 다음 상대를 고른다. */
function advance(r: Run, p: Player): Run {
  const searches = [...r.searches];
  while (searches[searches.length - 1].value != null && searches.length < STAT_KEYS.length) {
    const k = STAT_KEYS[searches.length];
    searches.push(startSearch(k, r.rungs[k]));
  }
  const s = searches[searches.length - 1];
  return { ...r, searches, opp: s.value == null ? pickOpponent(r.rungs[s.field], s, p.pos) : undefined };
}

function Place({ num }: { num: number }) {
  const notify = useNotify();
  const { data } = useData();
  const admin = useAdmin();
  const player = data?.players.find((p) => p.num === num);
  const [run, setRun] = useState<Run | null>(null);
  const [saving, setSaving] = useState(false);
  // 데이터가 오면 한 번 시작한다. 이후 데이터가 새로 와도(다른 사람 대결) 사다리는 시작 때 것으로 둔다.
  useEffect(() => { if (player && data && !run) setRun(begin(data.players, player)); }, [player, data, run]);

  const result = useMemo(() => {
    if (!run || run.searches.length < STAT_KEYS.length || run.searches.some((s) => s.value == null)) return null;
    return Object.fromEntries(run.searches.map((s) => [s.field, s.value as number])) as Record<StatKey, number>;
  }, [run]);

  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;
  const back = href(player ? `/squad/${num}/` : '/squad/');
  const head = <h1 className="page-title">{player ? `${player.name} 능력치 배치` : '능력치 배치'}{admin && <> <AdminTag /></>}</h1>;
  if (!player) return <>{head}<div className="panel"><p>이 선수를 찾지 못했습니다.</p><Button label="명단" size="lg" href={href('/squad/')} /></div></>;
  if (!admin) return <>{head}<div className="panel"><p>능력치 입력은 관리자만 할 수 있습니다. 처음 능력치는 본인이 선수 페이지에서 정합니다.</p><Button label="이전" size="lg" href={back} /></div></>;
  if (!run) return <Loading />;

  const onAnswer = (a: Answer) => {
    const i = run.searches.length - 1;
    const s = run.searches[i];
    if (!run.opp) return;
    const next = [...run.searches];
    next[i] = answer(run.rungs[s.field], s, a, run.opp);
    setRun(advance({ ...run, searches: next }, player));
  };
  const save = async () => {
    if (!result) return;
    setSaving(true);
    try {
      await placePlayer(num, result);
      notify.ok('능력치를 저장했습니다');
      location.href = back;
    }
    catch (e) { notify.error((e as Error).message); setSaving(false); }
  };

  if (result) {
    const placed = { ...player, ...result };
    const tier = tierByNum(data.players.map((p) => (p.num === num ? placed : p))).get(num);
    const had = ovr(player) > 0;
    return (
      <>
        {head}
        <section className="panel">
          <div className="panel-head"><h2>배치 결과</h2><span className="muted">종합 {ovr(placed)}{tier ? `, 예상 티어 ${tier}` : ''}</span></div>
          <dl className="kv">
            {STAT_KEYS.map((k) => <div key={k}><dt>{STAT_KO[k]}</dt><dd><b>{result[k]}</b>{had && player[k] !== result[k] && <span className="muted"> 이전 {player[k]}</span>}</dd></div>)}
          </dl>
          <div className="duel-foot">
            <Button label="재시작" size="lg" isDisabled={saving} onClick={() => setRun(begin(data.players, player))} />
            <Button label="저장" variant="primary" size="lg" isLoading={saving} onClick={save} />
          </div>
        </section>
      </>
    );
  }

  const s = run.searches[run.searches.length - 1];
  const opp = run.opp!;
  const fieldNo = run.searches.length;
  const side = (p: Player, tag: string, a: Answer) => (
    <button type="button" className="duel-pick" onClick={() => onAnswer(a)}>
      <Face p={p} size={72} /><b className="duel-name">{p.name}</b><span className="muted">{tag}</span>
    </button>
  );
  return (
    <>
      {head}
      <section className="panel duel">
        <p className="muted">항목 {fieldNo}/{STAT_KEYS.length}, {Math.min(s.asked + 1, expectedSteps(run.rungs[s.field]))}/{expectedSteps(run.rungs[s.field])}판</p>
        <h2 className="duel-q">{QUESTION[s.field]}</h2>
        <div className="duel-arena">{side(player, '새 선수', 'win')}{side(opp, `${STAT_KO[s.field]} ${opp[s.field]}`, 'lose')}</div>
        <div className="duel-foot">
          <Button label="모름" size="lg" onClick={() => onAnswer('unsure')} />
          <Button label="비슷함" size="lg" onClick={() => onAnswer('same')} />
        </div>
      </section>
      <p className="muted">기존 선수 숫자는 바뀌지 않습니다. 여섯 항목이 끝나면 한 번에 저장합니다.</p>
      <div className="bar"><Button label="종료" variant="ghost" size="lg" href={back} /></div>
    </>
  );
}

function PlacePage() {
  // 쿼리는 화면이 뜬 뒤에만 읽는다 — 정적 빌드에서 렌더 중에 읽으면 섬이 죽는다(2026-09-25 팀 수정 때 겪음).
  const [num, setNum] = useState<number | null>(null);
  useEffect(() => { setNum(Number(new URLSearchParams(location.search).get('num')) || 0); }, []);
  if (num == null) return <Loading />;
  return <Place num={num} />;
}

export default function PlaceApp() {
  return <ThemeRoot><div className="stack"><PlacePage /></div></ThemeRoot>;
}
