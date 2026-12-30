-- 멤버십과 장면 노트(2026-12-30). 회비 계좌에 입금한 팀원을 관리자가 「언제까지」로 켜 주면 경기 영상의 장면 노트를 본다.
-- 공개 데이터(get_all)에는 한 글자도 싣지 않는다. 누구나 보는 것은 경기별 개수(scene_counts)뿐이다.
-- 멤버십을 players 에 두지 않는 까닭: get_all 이 players 줄을 통째로 내보내 누가 회비를 냈는지 드러난다.
-- 있던 표와 함수는 고치지 않는다.
create table if not exists public.memberships (
  num int primary key references public.players (num) on delete cascade on update cascade,
  until date,                                  -- 이 날까지(그날 포함). null = 회원 아님
  can_write boolean not null default false     -- 장면 노트를 올려도 되는 사람
);
create table if not exists public.scenes (
  id bigserial primary key,
  match_id bigint not null references public.matches (id) on delete cascade,
  author int references public.players (num) on delete set null on update cascade,
  start_s int check (start_s between 0 and 86400),   -- null = 메모에서 시간을 못 읽은 줄
  end_s int check (end_s between 0 and 86400),
  body text not null check (length(body) between 1 and 1000),
  tag text not null default '' check (tag in ('', '공격', '수비', '패스')),
  mark text not null default '' check (mark in ('', '잘한 점', '아쉬운 점')),
  created_at timestamptz not null default now(),
  check (end_s is null or (start_s is not null and end_s > start_s))
);
create index if not exists scenes_match on public.scenes (match_id, start_s);

alter table public.memberships enable row level security;
alter table public.scenes enable row level security;
revoke all on public.memberships, public.scenes from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- ── 도우미 ────────────────────────────────────────────────────
create or replace function private.is_paid() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.memberships s where s.num = private.my_num() and s.until >= private.today_kst())
$$;
create or replace function private.can_write_scene() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or exists (select 1 from public.memberships s where s.num = private.my_num() and s.can_write)
$$;
-- 고치고 지우기: 관리자, 또는 허락이 남아 있는 올린 사람.
create or replace function private.require_scene_owner(p_id bigint) returns void
language plpgsql stable security definer set search_path = '' as $$
declare a int;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  select author into a from public.scenes where id = p_id;
  if private.is_admin() then
    if not found then raise exception '이미 지워진 장면입니다'; end if;
    return;
  end if;
  if not private.can_write_scene() or a is null or a is distinct from private.my_num() then raise exception '내가 올린 장면만 고칠 수 있습니다'; end if;
end $$;

-- ── 보기 ──────────────────────────────────────────────────────
create or replace function public.scene_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.match_id::text, x.c), '{}'::jsonb)
  from (select match_id, count(*) c from public.scenes group by match_id) x
$$;

create or replace function public.my_membership() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('paid', private.is_paid(), 'canWrite', private.can_write_scene(),
    'until', (select to_char(s.until, 'YYYY-MM-DD') from public.memberships s where s.num = private.my_num()))
$$;

-- 회원과 관리자는 전부, 올리는 사람은 회비와 상관없이 자기가 올린 것만. 그 밖에는 locked 와 개수만 보낸다.
create or replace function public.match_scenes(p_match bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me int; adm boolean; everything boolean; w boolean; total int; list jsonb;
begin
  select count(*) into total from public.scenes where match_id = p_match;
  if auth.uid() is null then
    return jsonb_build_object('locked', true, 'login', false, 'canWrite', false, 'total', total, 'scenes', '[]'::jsonb);
  end if;
  me := private.my_num(); adm := private.is_admin(); w := private.can_write_scene();
  everything := adm or private.is_paid();
  if not everything and not w then
    return jsonb_build_object('locked', true, 'login', true, 'canWrite', false, 'total', total, 'scenes', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'start', s.start_s, 'end', s.end_s, 'body', s.body, 'tag', s.tag, 'mark', s.mark,
      'by', coalesce(p.name, ''), 'mine', adm or (w and s.author is not null and s.author = me)) order by s.start_s nulls last, s.id), '[]'::jsonb)
    into list
    from public.scenes s left join public.players p on p.num = s.author
    where s.match_id = p_match and (everything or s.author = me);
  return jsonb_build_object('locked', false, 'login', true, 'canWrite', w, 'total', total, 'scenes', list);
end $$;

-- ── 올리기 ────────────────────────────────────────────────────
-- 메모 하나를 통째로. 한 줄이라도 잘못되면 아무것도 저장하지 않는다.
create or replace function public.add_scenes(p_match bigint, p_rows jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int; have int;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if not private.can_write_scene() then raise exception '장면을 올릴 권한이 없습니다'; end if;
  if not exists (select 1 from public.matches where id = p_match) then raise exception '그 경기가 없습니다'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception '장면이 없습니다'; end if;
  n := jsonb_array_length(p_rows);
  if n = 0 then raise exception '장면이 없습니다'; end if;
  select count(*) into have from public.scenes where match_id = p_match;
  if have + n > 300 then raise exception '한 경기에 장면은 300개까지입니다'; end if;
  insert into public.scenes (match_id, author, start_s, end_s, body)
    select p_match, private.my_num(), (r ->> 'start')::int, (r ->> 'end')::int, btrim(r ->> 'body')
    from jsonb_array_elements(p_rows) r;
  return jsonb_build_object('ok', true, 'count', n);
end $$;

create or replace function public.update_scene(p_id bigint, p_start int, p_end int, p_body text, p_tag text, p_mark text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_scene_owner(p_id);
  update public.scenes set start_s = p_start, end_s = p_end, body = btrim(p_body), tag = coalesce(p_tag, ''), mark = coalesce(p_mark, '') where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.delete_scene(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_scene_owner(p_id);
  delete from public.scenes where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ── 관리자 ────────────────────────────────────────────────────
create or replace function public.admin_membership(p_num int) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((select jsonb_build_object('until', to_char(s.until, 'YYYY-MM-DD'), 'canWrite', s.can_write)
    from public.memberships s where s.num = p_num), '{"until": null, "canWrite": false}'::jsonb);
end $$;

create or replace function public.set_membership(p_num int, p_until date, p_can_write boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.players where num = p_num) then raise exception '그 번호의 선수가 없습니다'; end if;
  insert into public.memberships (num, until, can_write) values (p_num, p_until, coalesce(p_can_write, false))
    on conflict (num) do update set until = excluded.until, can_write = excluded.can_write;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function private.is_paid(), private.can_write_scene(), private.require_scene_owner(bigint) from public, anon, authenticated;
revoke execute on function public.scene_counts(), public.my_membership(), public.match_scenes(bigint), public.add_scenes(bigint, jsonb),
  public.update_scene(bigint, int, int, text, text, text), public.delete_scene(bigint), public.admin_membership(int), public.set_membership(int, date, boolean) from public;
grant execute on function public.scene_counts(), public.my_membership(), public.match_scenes(bigint), public.add_scenes(bigint, jsonb),
  public.update_scene(bigint, int, int, text, text, text), public.delete_scene(bigint), public.admin_membership(int), public.set_membership(int, date, boolean) to anon, authenticated;

notify pgrst, 'reload schema';
