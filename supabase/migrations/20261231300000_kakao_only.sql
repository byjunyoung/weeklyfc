-- 로그인을 카카오 하나로(2026-12-31). 이메일 계정이 고른 이름은 본인이 카카오로 들어와 전화번호 확인을 거치면 기록째 이어받는다.
create or replace function private.is_kakao(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.identities i where i.user_id = p_uid and i.provider = 'kakao')
$$;
-- 이어받을 수 있는 이름: 이메일 계정이 갖고 있고 관리자 계정이 아닌 것. 관리자는 뒤 4자리만으로 넘기지 않는다.
create or replace function private.can_take_over(p_num int) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m join auth.users u on u.id = m.user_id
    where m.num = p_num and not private.is_kakao(m.user_id)
      and not exists (select 1 from public.settings s, unnest(string_to_array(s.value, ',')) e
        where s.key = 'admin_emails' and lower(btrim(e)) in (lower(coalesce(u.email, '')), lower(m.email)) and btrim(e) <> ''))
$$;
-- 계정만 바꾸고 이름·기록은 그대로 둔다.
create or replace function private.hand_over(p_num int, p_to uuid, p_email text) returns void
language plpgsql security definer set search_path = '' as $$
declare old uuid;
begin
  select user_id into old from public.members where num = p_num for update;
  if old is null then raise exception '연결된 계정이 없습니다'; end if;
  update public.votes set voter = p_to where voter = old;
  update public.placements set voter = p_to where voter = old;
  update public.potm_votes set voter = p_to where voter = old;
  update public.guestbook set author = p_to where author = old;
  update public.members set user_id = p_to, email = p_email where num = p_num;
end $$;

create or replace function public.claim(p_num integer, p_last4 text default null::text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare why text; mail text := coalesce(auth.jwt() ->> 'email', '');
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if private.my_num() is not null then raise exception '이미 이름을 골랐습니다'; end if;
  if not private.is_kakao(auth.uid()) then raise exception '로그아웃한 뒤 카카오로 로그인해 주세요'; end if;
  if not exists (select 1 from public.players where num = p_num) then raise exception '그 번호의 선수가 없습니다'; end if;
  perform 1 from public.members where num = p_num for update;
  if exists (select 1 from public.members where num = p_num) and not private.can_take_over(p_num) then raise exception '이미 다른 계정이 고른 이름입니다'; end if;
  if p_last4 is null then raise exception '화면을 새로고침한 뒤 다시 골라 주세요'; end if;
  why := private.phone_proof(p_num, p_last4);
  if why is not null then return jsonb_build_object('ok', false, 'error', why); end if;
  if exists (select 1 from public.members where num = p_num) then
    perform private.hand_over(p_num, auth.uid(), mail);
  else
    begin
      insert into public.members (user_id, num, email) values (auth.uid(), p_num, mail);
    exception when unique_violation then
      raise exception '이미 다른 계정이 고른 이름입니다';
    end;
  end if;
  return jsonb_build_object('ok', true, 'num', p_num);
end $$;

-- 이름을 고르는 중인 카카오 계정에게는 이어받을 수 있는 이름을 비어 있는 것으로 보여 준다.
create or replace function public.claimed_nums() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(m.num order by m.num), '[]'::jsonb) from public.members m
  where private.my_num() is not null or not coalesce(private.is_kakao(auth.uid()), false) or not private.can_take_over(m.num)
$$;
revoke execute on all functions in schema private from public, anon, authenticated;
notify pgrst, 'reload schema';
