-- 관리자가 포털에서 선수 등록 링크를 복사한다(2027-01-01). 초대 코드는 관리자에게만 내준다.
create or replace function public.admin_join_code() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return to_jsonb(coalesce((select value from public.settings where key = 'join_code'), ''));
end $$;
revoke all on function public.admin_join_code() from public;
grant execute on function public.admin_join_code() to anon, authenticated;
notify pgrst, 'reload schema';
