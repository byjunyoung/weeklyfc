-- 선수 메모는 관리자에게만 보낸다(2026-12-26 사용자 결정). 출생 연도·지인 관계가 적혀 있는데
-- 로그인 없이 부르는 get_all 에 이름과 함께 실려 나갔다. 값은 그대로 두고 공개 응답에서만 뺀다.
-- 관리자 편집 창은 get_all_full(require_admin)로 메모를 받으므로 저장할 때 지워지지 않는다.
-- all_data 의 나머지는 20261102000000_placement_quorum.sql 과 같다.
create or replace function private.all_data(p_with_phone boolean) returns jsonb
language sql stable security definer set search_path = '' as $$
  with a as (select private.is_admin() as admin)
  select jsonb_build_object(
    'players', coalesce((
      select jsonb_agg(case when p_with_phone then to_jsonb(p) else to_jsonb(p) - 'phone' - 'note' end order by p.num)
      from public.players p), '[]'::jsonb),
    'rotation', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.year, r.month) from public.rotation r), '[]'::jsonb),
    'fines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'date', coalesce(to_char(f.date, 'YYYY-MM-DD'), ''), 'match_id', f.match_id,
        'player', f.player, 'type', f.type, 'amount', f.amount, 'paid', f.paid) order by f.date, f.id)
      from public.fines f), '[]'::jsonb),
    -- 오래된 순(화면이 뒤집어 최신을 위로 올린다). 판정자는 관리자에게만.
    'statLog', coalesce((
      select jsonb_agg(jsonb_build_object(
        'ts', s.ts, 'by', case when a.admin then s.by end, 'by_name', case when a.admin then s.by_name else '' end, 'num', s.num,
        'field', s.field, 'before', s.before, 'after', s.after, 'via', s.via) order by s.ts, s.id)
      from (
        select *, row_number() over (partition by l.num order by l.ts desc, l.id desc) as rn
        from public.stat_log l
      ) s where s.rn <= 8), '[]'::jsonb),
    'matches', private.match_rows(30),
    'placing', jsonb_build_object('need', private.place_min(), 'count', coalesce((
      select jsonb_object_agg(x.num::text, x.c) from (select num, count(*) c from public.placements group by num) x), '{}'::jsonb))
  ) from a
$$;

notify pgrst, 'reload schema';
