-- 모임 통장 번호는 팀원에게만(2027-01-01). 값은 settings.team_account 에 따로 넣는다. 공개 저장소라 여기에 적지 않는다.
create or replace function public.team_account() returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(case when private.is_member() then coalesce((select value from public.settings where key = 'team_account'), '') else '' end)
$$;
revoke all on function public.team_account() from public;
grant execute on function public.team_account() to anon, authenticated;
notify pgrst, 'reload schema';
