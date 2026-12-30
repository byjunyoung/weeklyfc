-- 경기 시간과 구장(2026-12-31). 단톡방 공지에만 적던 것을 경기에 남겨 홈과 경기 화면에서도 보이게 한다.
-- save_match 는 그대로 두고 따로 넣는다. 옛 화면이 저장해도 이 값은 지워지지 않는다.
alter table public.matches add column if not exists start_time text not null default '';
alter table public.matches add column if not exists place text not null default '';

create or replace function private.match_rows(p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'date', to_char(m.date, 'YYYY-MM-DD'), 'lineup', m.lineup, 'video', m.video_url,
      'opponent', m.opponent, 'score_us', m.score_us, 'score_them', m.score_them, 'time', m.start_time, 'place', m.place,
      'tally', coalesce((select jsonb_object_agg(v.target::text, v.c)
                         from (select target, count(*) c from public.potm_votes where match_id = m.id group by target) v), '{}'::jsonb),
      'voters', (select count(*) from public.potm_votes where match_id = m.id)
    ) order by m.date desc, m.id desc), '[]'::jsonb)
  from (select * from public.matches order by date desc, id desc limit greatest(p_limit, 300)) m
$$;

create or replace function public.set_match_plan(p_id bigint, p_time text, p_place text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t text := btrim(coalesce(p_time, '')); w text := btrim(coalesce(p_place, ''));
begin
  perform private.require_admin();
  if length(t) > 20 or length(w) > 40 then raise exception '시간이나 구장 이름이 너무 깁니다'; end if;
  update public.matches set start_time = t, place = w, updated_at = now() where id = p_id;
  if not found then raise exception '그 경기가 없습니다'; end if;
  return jsonb_build_object('id', p_id, 'time', t, 'place', w);
end $$;

revoke execute on function private.match_rows(int) from public, anon, authenticated;
revoke execute on function public.set_match_plan(bigint, text, text) from public;
grant execute on function public.set_match_plan(bigint, text, text) to anon, authenticated;
notify pgrst, 'reload schema';
