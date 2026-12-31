-- 선수 등록(2026-12-31). 방장봇 링크(/join/?k=초대코드)로 들어와 카카오 로그인하고 적으면 승인 없이 바로 팀원이 된다.
-- 등록하면 팀 명단과 연락처가 열리므로 초대 코드를 확인한다. 코드는 저장소가 공개라 여기 적지 않고 DB 에서 만든다.
-- 코드를 바꾸려면: update public.settings set value = encode(extensions.gen_random_bytes(5), 'hex') where key = 'join_code';
insert into public.settings (key, value) values ('join_code', encode(extensions.gen_random_bytes(5), 'hex')) on conflict (key) do nothing;

create or replace function public.join_team(p_code text, p_name text, p_phone text, p_pos text, p_foot text, p_birth int default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int; nm text := regexp_replace(coalesce(p_name, ''), '\s', '', 'g'); d text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if not private.is_kakao(auth.uid()) then raise exception '로그아웃한 뒤 카카오로 로그인해 주세요'; end if;
  if not exists (select 1 from public.settings where key = 'join_code' and value <> '' and value = p_code) then raise exception '단톡방 입장 인사의 링크로 다시 들어와 주세요'; end if;
  perform pg_advisory_xact_lock(hashtext('join_team'));   -- 동시에 등록해도 번호가 겹치지 않게 한 줄로 세운다
  if private.my_num() is not null then raise exception '이미 등록했습니다'; end if;
  if char_length(nm) not between 2 and 10 then raise exception '이름을 2~10자로 넣어 주세요'; end if;
  if d !~ '^01[016789]\d{7,8}$' then raise exception '휴대폰 번호를 확인해 주세요'; end if;
  if coalesce(p_pos, '') not in ('', 'GK', 'DF', 'MF', 'FW') then raise exception '포지션을 다시 골라 주세요'; end if;
  if coalesce(p_foot, '') not in ('오른발', '왼발', '양발') then raise exception '주발을 골라 주세요'; end if;
  if p_birth is not null and p_birth not between 1940 and extract(year from private.today_kst())::int - 10 then raise exception '출생 연도를 확인해 주세요'; end if;
  if exists (select 1 from public.players p where regexp_replace(p.phone, '\D', '', 'g') = d or regexp_replace(p.name, '\s', '', 'g') = nm) then
    raise exception '이미 명단에 있는 이름이나 번호입니다. 오른쪽 위 「이름 선택」에서 본인을 골라 주세요'; end if;
  select min(g) into n from generate_series(1, (select count(*)::int + 1 from public.players)) g where not exists (select 1 from public.players p where p.num = g);
  insert into public.players (num, name, phone, pos, foot, note)   -- 등번호는 트리거가 빈 번호로 채운다
    values (n, nm, regexp_replace(d, '^(\d{3})(\d+)(\d{4})$', '\1-\2-\3'), coalesce(p_pos, ''), p_foot, case when p_birth is null then '' else p_birth || '년생' end);
  insert into public.members (user_id, num, email) values (auth.uid(), n, coalesce(auth.jwt() ->> 'email', ''));
  return jsonb_build_object('ok', true, 'num', n);
end $$;
revoke execute on function public.join_team(text, text, text, text, text, int) from public;
grant execute on function public.join_team(text, text, text, text, text, int) to anon, authenticated;

-- 처음 능력치는 본인이 직접 정한다. 능력치가 하나도 없을 때 한 번뿐이고, 그다음은 티어 대결로 움직인다.
create or replace function public.set_first_stats(p_stats jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me int := private.my_num(); f text; v int; who text;
begin
  if me is null then raise exception '먼저 내 이름을 골라 주세요'; end if;
  select name into who from public.players where num = me for update;
  if not private.unplaced(me) then raise exception '능력치는 처음 한 번만 직접 정할 수 있습니다'; end if;
  foreach f in array array['pace', 'dribble', 'pass', 'shoot', 'defend', 'stamina'] loop
    v := private.int_or_null(p_stats->>f);
    if v is null or v not between 1 and 99 then raise exception '능력치는 1~99 입니다'; end if;
    execute format('update public.players set %I = $1 where num = $2', f) using v, me;
    insert into public.stat_log (ts, by, by_name, num, field, before, after, via) values (clock_timestamp(), me, coalesce(who, ''), me, f, 0, v, 'self');
  end loop;
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.set_first_stats(jsonb) from public;
grant execute on function public.set_first_stats(jsonb) to anon, authenticated;

-- 팀원 여럿의 판정으로 정하던 길(2026-11-02)은 닫는다. 모아 둔 판정(placements)은 남겨 두고 쓰지 않는다. 관리자의 place_player 는 그대로.
create or replace function public.submit_placement(p_num int, p_stats jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  raise exception '이제 처음 능력치는 본인이 직접 정합니다. 화면을 새로고침해 주세요';
end $$;
notify pgrst, 'reload schema';
