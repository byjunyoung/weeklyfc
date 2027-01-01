-- 홈의 「최근 활동」(2027-01-02 사용자 요청). 30일 안에 누가 피드백과 댓글을 남겼고 누가 새로 들어왔는지. 이름을 고른 팀원과 관리자에게만.
-- 적은 사실만 싣고 내용은 싣지 않는다. 티어 대결은 판정자가 팀원에게 익명이라(2026-09-29 결정) 넣지 않는다. 읽음과 의견도 넣지 않는다.
create or replace function public.team_activity() returns jsonb
language sql stable security definer set search_path = '' as $$
  with ok as (select 1 where private.my_num() is not null or private.is_admin()),
  acts as (
    select 'feedback' kind, s.author num, s.match_id, count(*) n, max(s.created_at) at from public.scenes s
      where s.created_at > now() - interval '30 days' group by s.author, s.match_id, (s.created_at at time zone 'Asia/Seoul')::date
    union all
    select 'reply', r.author, s.match_id, count(*), max(r.created_at) from public.scene_replies r join public.scenes s on s.id = r.scene_id
      where not r.gone and not s.secret and r.created_at > now() - interval '30 days' group by r.author, s.match_id, (r.created_at at time zone 'Asia/Seoul')::date
    union all
    select 'join', m.num, null, 1, m.claimed_at from public.members m where m.num is not null and m.claimed_at > now() - interval '30 days'),
  x as (select a.*, m.date from ok, acts a join public.players p on p.num = a.num left join public.matches m on m.id = a.match_id order by a.at desc limit 30)
  select jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_object('kind', x.kind, 'num', x.num, 'match', x.match_id, 'date', x.date, 'n', x.n, 'at', x.at) order by x.at desc) from x), '[]'::jsonb),
    'week', (select jsonb_build_object('n', count(*), 'people', count(distinct s.author)) from ok, public.scenes s where s.created_at > now() - interval '7 days'))
$$;
revoke execute on function public.team_activity() from public;
grant execute on function public.team_activity() to anon, authenticated;
notify pgrst, 'reload schema';
