-- 로그인하지 않으면 제한된 정보만(2026-12-31). 화면이 아니라 서버가 가린다.
--   이름을 고른 팀원·관리자: 전부 (전과 같음)
--   로그인만 한 계정: 이름을 고를 수 있게 번호와 이름만 더 (아무 이메일이나 가입되므로 전화번호 확인 전에는 팀원으로 보지 않는다)
--   그 밖: 경기 날짜·상대·점수·인원 수·영상
create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and (private.my_num() is not null or private.is_admin())
$$;

create or replace function private.limited_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('limited', true,
    'players', case when auth.uid() is null then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('num', p.num, 'jersey', p.jersey, 'name', p.name) order by p.num) from public.players p), '[]'::jsonb) end,
    'rotation', '[]'::jsonb, 'fines', '[]'::jsonb, 'statLog', '[]'::jsonb,
    'matches', coalesce((select jsonb_agg(jsonb_build_object(
        'id', m.id, 'date', to_char(m.date, 'YYYY-MM-DD'), 'lineup', '[]'::jsonb, 'video', m.video_url,
        'opponent', m.opponent, 'score_us', m.score_us, 'score_them', m.score_them,
        'people', (select coalesce(sum(jsonb_array_length(t->'members')), 0) from jsonb_array_elements(m.lineup) t)
      ) order by m.date desc, m.id desc) from public.matches m), '[]'::jsonb))
$$;

create or replace function public.get_all() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then private.all_data(false) else private.limited_data() end
$$;

-- 이름과 능력치가 나가던 나머지 통로. 본문은 그대로 private 으로 옮기고 앞에 확인만 붙인다.
alter function public.stat_history(int) set schema private;
create function public.stat_history(p_num int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then private.stat_history(p_num) else '[]'::jsonb end
$$;
alter function public.guestbook(int) set schema private;
create function public.guestbook(p_num int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then private.guestbook(p_num) else '[]'::jsonb end
$$;
alter function public.recent_guestbook(int) set schema private;
create function public.recent_guestbook(p_limit int default 3) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then private.recent_guestbook(p_limit) else '[]'::jsonb end
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.get_all(), public.stat_history(int), public.guestbook(int), public.recent_guestbook(int) from public;
grant execute on function public.get_all(), public.stat_history(int), public.guestbook(int), public.recent_guestbook(int) to anon, authenticated;
notify pgrst, 'reload schema';
