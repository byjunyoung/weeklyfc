-- 장면에 멤버 태그(2026-12-30). 태그한 장면은 그 사람과 올린 사람, 관리자만 본다. 태그가 없으면 이름을 고른 팀원 모두가 본다.
-- 멤버십 기한은 더 이상 보기를 가르지 않는다(표와 기한 값은 남겨 둔다). 올리기 허락(can_write)은 그대로 쓴다.
-- only_tagged 를 따로 두는 까닭: 태그된 선수를 명단에서 지우면 태그 줄도 사라지는데, 그때 모두에게 열리면 안 된다.
alter table public.scenes add column if not exists only_tagged boolean not null default false;
create table if not exists public.scene_tags (
  scene_id bigint not null references public.scenes (id) on delete cascade,
  num int not null references public.players (num) on delete cascade on update cascade,
  primary key (scene_id, num)
);
create index if not exists scene_tags_num on public.scene_tags (num);
alter table public.scene_tags enable row level security;
revoke all on public.scene_tags from anon, authenticated;

create or replace function private.can_see_scene(p_id bigint, p_author int, p_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or (private.my_num() is not null and (not p_only or coalesce(p_author = private.my_num(), false)
    or exists (select 1 from public.scene_tags t where t.scene_id = p_id and t.num = private.my_num())))
$$;
create or replace function private.tag_scene(p_id bigint, p_who int[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from unnest(p_who) w where w is null or not exists (select 1 from public.players p where p.num = w)) then raise exception '명단에 없는 선수입니다'; end if;
  delete from public.scene_tags where scene_id = p_id;
  insert into public.scene_tags (scene_id, num) select distinct p_id, w from unnest(p_who) w;
  update public.scenes set only_tagged = cardinality(p_who) > 0 where id = p_id;
end $$;

-- 개수도 내가 볼 수 있는 것만 센다. 로그인 전에는 모두에게 열린 것만.
create or replace function public.scene_counts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.match_id::text, x.c), '{}'::jsonb)
  from (select s.match_id, count(*) c from public.scenes s where not s.only_tagged or private.can_see_scene(s.id, s.author, s.only_tagged) group by s.match_id) x
$$;

create or replace function public.match_scenes(p_match bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me int; adm boolean; w boolean; total int; list jsonb;
begin
  me := private.my_num(); adm := private.is_admin();
  if auth.uid() is null or (me is null and not adm) then
    select count(*) into total from public.scenes where match_id = p_match and not only_tagged;
    return jsonb_build_object('locked', true, 'login', auth.uid() is not null, 'canWrite', false, 'total', total, 'scenes', '[]'::jsonb);
  end if;
  w := private.can_write_scene();
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'start', s.start_s, 'end', s.end_s, 'body', s.body, 'tag', s.tag, 'mark', s.mark,
      'by', coalesce(p.name, ''), 'mine', adm or (w and s.author is not null and s.author = me), 'only', s.only_tagged,
      'who', (select coalesce(jsonb_agg(jsonb_build_object('num', t.num, 'name', q.name) order by q.name), '[]'::jsonb)
              from public.scene_tags t join public.players q on q.num = t.num where t.scene_id = s.id)) order by s.start_s nulls last, s.id), '[]'::jsonb)
    into list
    from public.scenes s left join public.players p on p.num = s.author
    where s.match_id = p_match and private.can_see_scene(s.id, s.author, s.only_tagged);
  return jsonb_build_object('locked', false, 'login', true, 'canWrite', w, 'total', jsonb_array_length(list), 'scenes', list);
end $$;

-- 홈의 「받은 피드백」. 나를 태그한 것만, 내가 쓴 것은 빼고 경기별로 센다.
create or replace function public.my_feedback() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(x.match_id::text, x.c), '{}'::jsonb)
  from (select s.match_id, count(*) c from public.scenes s join public.scene_tags t on t.scene_id = s.id
        where t.num = private.my_num() and s.author is distinct from t.num group by s.match_id) x
$$;
revoke execute on function public.my_feedback() from public;
grant execute on function public.my_feedback() to anon, authenticated;

-- 인자가 늘어 옛 함수는 지우고 다시 만든다. 새 인자는 기본값이 있어 옛 화면도 그대로 돈다.
drop function if exists public.add_scenes(bigint, jsonb);
create or replace function public.add_scenes(p_match bigint, p_rows jsonb, p_who int[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n int; have int; r jsonb; i bigint;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  if not private.can_write_scene() then raise exception '피드백 등록 권한이 없습니다'; end if;
  if not exists (select 1 from public.matches where id = p_match) then raise exception '그 경기가 없습니다'; end if;
  if p_rows is null or jsonb_typeof(p_rows) <> 'array' then raise exception '등록할 피드백이 없습니다'; end if;
  n := jsonb_array_length(p_rows);
  if n = 0 then raise exception '등록할 피드백이 없습니다'; end if;
  select count(*) into have from public.scenes where match_id = p_match;
  if have + n > 300 then raise exception '한 경기에 피드백은 300개까지입니다'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    insert into public.scenes (match_id, author, start_s, end_s, body)
      values (p_match, private.my_num(), (r ->> 'start')::int, (r ->> 'end')::int, btrim(r ->> 'body')) returning id into i;
    perform private.tag_scene(i, coalesce(p_who, '{}'));
  end loop;
  return jsonb_build_object('ok', true, 'count', n);
end $$;

-- p_who 를 안 보내면 태그는 그대로 둔다.
drop function if exists public.update_scene(bigint, int, int, text, text, text);
create or replace function public.update_scene(p_id bigint, p_start int, p_end int, p_body text, p_tag text, p_mark text, p_who int[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_scene_owner(p_id);
  update public.scenes set start_s = p_start, end_s = p_end, body = btrim(p_body), tag = coalesce(p_tag, ''), mark = coalesce(p_mark, '') where id = p_id;
  if p_who is not null then perform private.tag_scene(p_id, p_who); end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function private.can_see_scene(bigint, int, boolean), private.tag_scene(bigint, int[]) from public, anon, authenticated;
revoke execute on function public.add_scenes(bigint, jsonb, int[]), public.update_scene(bigint, int, int, text, text, text, int[]) from public;
grant execute on function public.add_scenes(bigint, jsonb, int[]), public.update_scene(bigint, int, int, text, text, text, int[]) to anon, authenticated;
notify pgrst, 'reload schema';
