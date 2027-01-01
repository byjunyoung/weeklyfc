// src/react/teams/TeamsApp.tsx — 팀짜기(자체전). 온 사람을 고르고, 조끼 색 팀으로 갈라,
// 카톡에 붙여넣을 텍스트로 낸다. 계산은 전부 lib/teams.ts(순수), 여기는 배선과 화면만.
//
// 옮기기는 **눌러서 고르고 팀을 누르는** 방식이다(끌기 아님) — 폰에서 쓰는 기능이고,
// 피치에서 이미 "자리 누르고 선수 누르기"로 쓰고 있어 같은 손버릇이 된다.
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { saveMatch, setMatchPlan } from '../../lib/api';
import { seoulToday } from '../../lib/html';
import { comingSaturday, fromMatch, guestLabel, matchLabel, snapshot, snapshotSquad } from '../../lib/matches';
import * as T from '../../lib/teams';
import { nextPlan } from '../../lib/adminTodo';
import { applyRoster } from '../../lib/kakao';
import { PLACES } from '../../lib/rules';
import { href } from '../../lib/url';
import { messageLink } from '../kakao/messages';
import PasteRoster from '../kakao/PasteRoster';
import MemberOnly from '../MemberOnly';
import ThemeRoot from '../ThemeRoot';
import { Face, Loading, Section, Seg, useConfirm, useNotify } from '../ui';
import { useAdmin } from '../useAdmin';
import { useData } from '../useData';

function Teams() {
  const notify = useNotify();
  const [confirm, confirmEl] = useConfirm();
  const { data } = useData();
  const [st, setSt] = useState<T.TeamsState>(() => T.initialTeams());
  const [picked, setPicked] = useState<string | null>(null);   // 옮기려고 고른 사람
  const [guestName, setGuestName] = useState('');
  const [pasting, setPasting] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const admin = useAdmin();
  // 매치로 저장(2026-09-25). 날짜는 그날 하루가 매치 하나이고 기본은 다가오는 토요일. 저장은 관리자만, 초안은 그대로 둔다.
  const [dateIn, setDate] = useState<string | null>(null);   // 손대기 전(null)에는 캘린더의 다음 일정, 없으면 토요일
  const date = dateIn ?? (data && nextPlan(data, seoulToday())?.date) ?? comingSaturday(seoulToday());
  const [saving, setSaving] = useState(false);
  // 시간과 구장 — 손대기 전(null)에는 고치는 경기나 그날 저장된 경기의 값, 없으면 캘린더, 그다음 지난번 값이 보인다
  const [timeIn, setTime] = useState<string | null>(null);
  const [placeIn, setPlace] = useState<string | null>(null);
  // 저장된 매치 고치기(2026-09-25): /matches/new/?edit=ID 로 들어오면 그 매치를 불러와 초안을 대체한다. 한 번만.
  // 빌드 때는 location 이 없다(정적 빌드 — 프론트매터·초기 렌더에서 쿼리를 읽지 말 것). 화면이 뜬 뒤에만 읽는다.
  const [editId, setEditId] = useState<number | null>(null);
  useEffect(() => { const n = Number(new URLSearchParams(location.search).get('edit')); if (Number.isInteger(n) && n > 0) setEditId(n); }, []);
  const [editing, setEditing] = useState<{ id: number; date: string } | null>(null);
  // 자체전 / 상대팀전(2026-09-28). 상대팀전은 온 사람 전부가 우리 팀 하나 — 조끼 나누기는 안 쓴다.
  const [kind, setKind] = useState<'internal' | 'external'>('internal');
  const [opponent, setOpponent] = useState('');
  const external = kind === 'external';

  // 초안은 명단과 무관하게 한 번만 불러온다 — 예전엔 명단을 기다렸다 그걸로 걸렀는데,
  // 첫 값이 비었거나 낡으면 초안이 잘린 채 저장됐다(2026-09-22 리뷰). 안 온 사람을 거르는 건
  // 화면(membersOf)이 한다.
  useEffect(() => { setSt(T.load(seoulToday())); setLoaded(true); }, []);
  useEffect(() => {
    if (editId == null || editing || !data) return;
    const m = data.matches.find((x) => x.id === editId);
    if (!m) { notify.error('그 경기를 찾지 못했습니다'); return; }
    setSt(fromMatch(m, data.players));
    setDate(m.date);
    setKind(m.opponent ? 'external' : 'internal');
    setOpponent(m.opponent);
    setEditing({ id: m.id, date: m.date });
    setPicked(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId, data]);

  // 저장은 상태가 바뀐 뒤에 따로 한다 — commit 안에서 하면 연타 때 낡은 스냅샷이 저장된다.
  // 지난 매치를 고치는 중엔 초안에 쓰지 않는다 — 고치던 매치의 사람들이 다음 새 매치에 그대로 골라져 나왔다.
  useEffect(() => { if (loaded && editId == null) T.save(st, seoulToday()); }, [st, loaded, editId]);

  // 갱신은 항상 **직전 상태**에서 계산한다(렌더 시점의 st 를 클로저로 잡으면 연타가 날아간다).
  const commit = (fn: (prev: T.TeamsState) => T.TeamsState): void => { setSt(fn); };

  if (!data) return <Loading />;
  if (data.limited) return <MemberOnly />;

  const players = data.players;
  const base = editing ? data.matches.find((m) => m.id === editing.id) : data.matches.find((m) => m.date === date) ?? data.schedule?.find((p) => p.date === date) ?? data.matches.find((m) => m.time || m.place);
  const time = timeIn ?? base?.time ?? '', place = placeIn ?? base?.place ?? '';
  const snap = external ? snapshotSquad(st, players) : snapshot(st, players);   // 저장 가능 여부(자체전: 안 정한 사람 없음·팀 둘 이상)
  const views = T.teamViews(st, players);
  const rest = T.unassigned(st, players);
  const total = T.membersOf(st, players).length;

  function onAddGuest(): void {
    const name = guestName.trim();
    if (!name) return;
    commit((prev) => T.addGuest(prev, `${Date.now().toString(36)}`, name));
    setGuestName('');
  }
  function onMemberTap(key: string): void { if (external) return; setPicked(picked === key ? null : key); }   // 상대팀전엔 옮길 팀이 없다
  function onTeamTap(team: number | null): void {
    if (picked == null) return;
    commit((prev) => T.moveTo(prev, picked, team));
    setPicked(null);
  }

  async function onSaveMatch(): Promise<void> {
    if (!snap.ok) { notify.error(snap.error); return; }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { notify.error('날짜를 골라 주세요'); return; }
    if (external && !opponent.trim()) { notify.error('상대팀 이름을 넣어 주세요'); return; }
    const run = async () => {
      setSaving(true);
      try {
        const id = await saveMatch(date, snap.lineup, null, external ? opponent.trim() : '');
        await setMatchPlan(id, time.trim(), place.trim());
        notify.ok(`${matchLabel(date)} 경기를 저장했습니다`);
        if (editId == null) T.save(T.freshFrom(st), seoulToday());   // 저장한 매치의 사람들은 다음 새 매치에 남기지 않는다
        // 아직 안 치른 경기면 곧바로 단톡방 공지를 연다(전날 밤 팀을 짜고 올리던 순서 그대로)
        location.href = href(date >= seoulToday() ? messageLink(id, 'notice') : `/matches/scenes/?id=${id}`);
      } catch (e) { notify.error((e as Error).message); }
      finally { setSaving(false); }
    };
    if (editing && editing.date === date) { await run(); return; }   // 고치던 매치 그대로 — 덮어쓰기가 목적이다
    // 같은 날짜가 이미 있으면 덮어쓴다 — 표는 남으니 알려만 주고 진행.
    if ((data?.matches ?? []).some((m) => m.date === date)) {
      confirm({ title: `${matchLabel(date)} 경기가 이미 있습니다`, description: '저장된 팀 구성을 이걸로 덮어씁니다.', action: '덮어쓰기', run });
    } else await run();
  }

  const byNum = new Map(players.map((p) => [p.num, p]));
  const chip = (m: T.Member) => {
    const p = m.num != null ? byNum.get(m.num) : undefined;
    return (
      <button type="button" key={m.key} className="chip" aria-pressed={picked === m.key} onClick={() => onMemberTap(m.key)}>
        {p && <Face p={p} size={24} />}{m.num == null ? guestLabel(m.name) : m.name}
      </button>
    );
  };
  const spread = T.avgSpread(st, players);

  return (
    <div className="stack">
      {editing && <Banner status="info" title={`${matchLabel(editing.date)} 경기를 고치는 중입니다`} description="저장하면 그 경기의 팀 구성이 이걸로 바뀝니다." />}
      <Seg label="경기 종류" fill value={kind} onChange={(v) => { setPicked(null); setKind(v); }}
        options={[{ label: '자체전', value: 'internal' as const }, { label: '상대팀전', value: 'external' as const }]} />

      <Section title="온 사람" aside={<span className="muted">{total}명</span>}>
        <div className="bar"><Button label="명단 붙여넣기" onClick={() => setPasting(true)} /></div>
        <div className="chips">
          {[...players].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map((p) => (
            <button type="button" key={p.num} className="chip" aria-pressed={st.picked.includes(p.num)}
              onClick={() => { setPicked(null); commit((prev) => T.togglePicked(prev, p.num)); }}>{p.name}</button>
          ))}
          {st.guests.map((g) => (
            <button type="button" key={g.id} className="chip" aria-pressed="true" aria-label={`용병 ${g.name} 제외`}
              onClick={() => { setPicked(null); commit((prev) => T.removeGuest(prev, g.id)); }}>{guestLabel(g.name)} <span aria-hidden="true">×</span></button>
          ))}
        </div>
        <div className="with-btn">
          <TextInput label="용병 이름" isLabelHidden placeholder="용병 이름" size="lg" value={guestName} onChange={(v) => setGuestName(v.slice(0, 20))} onEnter={onAddGuest} />
          <Button label="용병 추가" size="lg" onClick={onAddGuest} />
        </div>
      </Section>

      {!external && (
        <Section title="팀 나누기">
          <div className="bar">
            <Seg label="팀 수" value={st.teams} onChange={(v) => { setPicked(null); commit((prev) => T.setTeams(prev, v)); }}
              options={Array.from({ length: T.MAX_TEAMS - T.MIN_TEAMS + 1 }, (_, i) => ({ value: T.MIN_TEAMS + i, label: `${T.MIN_TEAMS + i}팀` }))} />
            <Button label="자동 배치" variant="primary" size="lg" isDisabled={total === 0} onClick={() => { setPicked(null); commit((prev) => T.autoBalance(prev, players, Math.random)); }} />
          </div>
          <p className="muted" aria-live="polite">{picked ? '옮길 팀을 누르세요. 이름을 다시 누르면 취소됩니다.' : '이름을 누르고 팀을 누르면 옮겨집니다.'}</p>
          {spread > T.SPREAD_WARN && <Banner status="warning" title={`팀 평균이 ${spread} 벌어져 있습니다`} description="인원이 적거나 팀이 많으면 더 맞추기 어렵습니다." />}
          <div className="teams">
            {views.map((t, i) => (
              <div key={t.vest.key} className={`team${picked ? ' is-target' : ''}`}>
                <button type="button" className="team-head" aria-label={picked ? `${t.vest.label}팀으로 이동` : `${t.vest.label}팀 ${t.members.length}명`}
                  aria-disabled={picked == null} onClick={() => onTeamTap(i)}>
                  <span className="vest" style={{ background: t.vest.color }} aria-hidden="true" /><b>{t.vest.label}</b>
                  <span className="muted">{t.members.length}명{t.avg != null ? `, 평균 ${t.avg}` : ''}</span>{picked && <span className="row-end">여기로</span>}
                </button>
                <div className="chips">{t.members.map(chip)}</div>
              </div>
            ))}
            {rest.length > 0 && (
              <div className={`team${picked ? ' is-target' : ''}`}>
                <button type="button" className="team-head" aria-label={picked ? '팀에서 제외' : `아직 안 정한 사람 ${rest.length}명`} aria-disabled={picked == null} onClick={() => onTeamTap(null)}>
                  <b>아직 안 정함</b><span className="muted">{rest.length}명</span>{picked && <span className="row-end">여기로</span>}
                </button>
                <div className="chips">{rest.map(chip)}</div>
              </div>
            )}
          </div>
        </Section>
      )}

      {admin ? (
        <Section title="경기로 저장" admin>
          <div className="two">
            <label className="field"><span>날짜</span><input type="date" value={date} max="2099-12-31" onChange={(e) => setDate(e.target.value)} /></label>
            {external && <TextInput label="상대팀" size="lg" placeholder="예: FC 강남" value={opponent} onChange={(v) => setOpponent(v.slice(0, 30))} />}
          </div>
          <div className="two">
            <TextInput label="시간" size="lg" placeholder="예: 10시" value={time} onChange={(v) => setTime(v.slice(0, 20))} />
            <TextInput label="구장" size="lg" placeholder="예: 모란공원" value={place} onChange={(v) => setPlace(v.slice(0, 40))} />
          </div>
          <div className="chips" role="group" aria-label="자주 가는 구장">
            {PLACES.map((x) => <button key={x} type="button" className="chip" aria-pressed={place === x} onClick={() => setPlace(place === x ? '' : x)}>{x}</button>)}
          </div>
          <p className="muted">다른 구장은 네이버 지도에 나오는 이름으로 적어 주세요.</p>
          <Button label="경기로 저장" variant="primary" size="lg" width="100%" isLoading={saving} onClick={onSaveMatch} />
          {external && <p className="muted">스코어는 경기 뒤 지난 경기에서 넣습니다.</p>}
        </Section>
      ) : <p className="muted">경기 저장은 관리자만 할 수 있습니다.</p>}
      {confirmEl}
      <PasteRoster open={pasting} onClose={() => setPasting(false)} players={players}
        onApply={(r) => { setPicked(null); commit((prev) => applyRoster(prev, r, players, Math.random)); notify.ok(`${r.picked.length + r.guests.length}명을 ${external ? '채웠습니다' : '팀으로 나눴습니다'}`); }} />
    </div>
  );
}

export default function TeamsApp() {
  return <ThemeRoot><Teams /></ThemeRoot>;
}
