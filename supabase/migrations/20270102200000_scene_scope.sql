-- 공개 범위를 태그와 나눈다(2027-01-02 사용자 결정). 전체 공개(all), 태그한 사람만(only), 나만 보기(me).
-- 태그는 알림만 보내고 범위를 바꾸지 않는다. 나만 보기는 태그가 없고 only_tagged 도 참이라, 이 칸을 모르는 조회에서도 새지 않는다.
alter table public.scenes add column if not exists secret boolean not null default false;

CREATE OR REPLACE FUNCTION private.can_see_scene(p_id bigint, p_author integer, p_only boolean)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  -- 나만 보기는 관리자에게도 안 보인다
  select (private.is_admin() and not exists (select 1 from public.scenes x where x.id = p_id and x.secret)) or (private.my_num() is not null and (not p_only or coalesce(p_author = private.my_num(), false)
    or exists (select 1 from public.scene_tags t where t.scene_id = p_id and t.num = private.my_num())))
$function$;

CREATE OR REPLACE FUNCTION private.require_scene_owner(p_id bigint)
 RETURNS void
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a int; x boolean;
begin
  if auth.uid() is null then raise exception '로그인이 필요합니다'; end if;
  select author, secret into a, x from public.scenes where id = p_id;
  if private.is_admin() then
    if not found then raise exception '이미 지워진 장면입니다'; end if;
    if not x or coalesce(a = private.my_num(), false) then return; end if;
    raise exception '이미 지워진 장면입니다';
  end if;
  if not private.can_write_scene() or a is null or a is distinct from private.my_num() then raise exception '내가 올린 장면만 고칠 수 있습니다'; end if;
end $function$;

create or replace function private.scope_scene(p_id bigint, p_who int[], p_scope text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.scenes;
begin
  select * into s from public.scenes where id = p_id;
  if p_scope is null then   -- 범위를 모르는 옛 화면: 태그가 있으면 그 사람만. 나만 보기였던 글은 그대로 둔다.
    if not s.secret then perform private.tag_scene(p_id, p_who); end if;
    return;
  end if;
  if p_scope not in ('all', 'only', 'me') then raise exception '공개 범위를 골라 주세요'; end if;
  if p_scope = 'me' and s.author is distinct from private.my_num() then raise exception '내가 쓴 피드백만 나만 보기로 바꿀 수 있습니다'; end if;
  if p_scope = 'only' and cardinality(p_who) = 0 then raise exception '태그한 선수가 없습니다'; end if;
  perform private.tag_scene(p_id, case when p_scope = 'me' then '{}' else p_who end);
  update public.scenes set only_tagged = p_scope <> 'all', secret = p_scope = 'me' where id = p_id;
end $$;
revoke execute on function private.scope_scene(bigint, int[], text) from public;

CREATE OR REPLACE FUNCTION public.add_scenes(p_match bigint, p_rows jsonb, p_who integer[] DEFAULT '{}'::integer[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    insert into public.scenes (match_id, author, start_s, end_s, body, mark)
      values (p_match, private.my_num(), (r ->> 'start')::int, (r ->> 'end')::int, btrim(r ->> 'body'), coalesce(r ->> 'mark', '')) returning id into i;
    perform private.scope_scene(i, case when jsonb_typeof(r -> 'who') = 'array' then array(select x::int from jsonb_array_elements_text(r -> 'who') x) else coalesce(p_who, '{}') end, r ->> 'scope');
  end loop;
  return jsonb_build_object('ok', true, 'count', n);
end $function$;

drop function public.update_scene(bigint, int, int, text, text, text, int[]);
CREATE OR REPLACE FUNCTION public.update_scene(p_id bigint, p_start integer, p_end integer, p_body text, p_tag text, p_mark text, p_who integer[] DEFAULT NULL::integer[], p_scope text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform private.require_scene_owner(p_id);
  update public.scenes set start_s = p_start, end_s = p_end, body = btrim(p_body), tag = coalesce(p_tag, ''), mark = coalesce(p_mark, '') where id = p_id;
  if p_who is not null then perform private.scope_scene(p_id, p_who, p_scope); end if;
  return jsonb_build_object('ok', true);
end $function$;
revoke execute on function public.update_scene(bigint, int, int, text, text, text, int[], text) from public;
grant execute on function public.update_scene(bigint, int, int, text, text, text, int[], text) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.match_scenes(p_match bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare me int; adm boolean; w boolean; total int; list jsonb; others jsonb;
begin
  me := private.my_num(); adm := private.is_admin();
  if auth.uid() is null or (me is null and not adm) then
    select count(*) into total from public.scenes where match_id = p_match;
    return jsonb_build_object('locked', true, 'login', auth.uid() is not null, 'canWrite', false, 'total', total, 'scenes', '[]'::jsonb);
  end if;
  w := private.can_write_scene();
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'start', s.start_s, 'end', s.end_s, 'body', s.body, 'tag', s.tag, 'mark', s.mark,
      'by', coalesce(p.name, ''), 'mine', adm or (w and s.author is not null and s.author = me), 'only', s.only_tagged, 'secret', s.secret,
      'who', (select coalesce(jsonb_agg(jsonb_build_object('num', t.num, 'name', q.name) order by q.name), '[]'::jsonb)
              from public.scene_tags t join public.players q on q.num = t.num where t.scene_id = s.id),
      'likes', (select count(*) from public.scene_likes k where k.scene_id = s.id),
      'liked', exists (select 1 from public.scene_likes k where k.scene_id = s.id and k.num = me),
      'canLike', private.can_like_scene(s.id, s.author, s.only_tagged),
      'myReads', case when private.got_scene(s.id, s.author, s.only_tagged) then coalesce((select r.n from public.scene_reads r where r.scene_id = s.id and r.num = me), 0) end,
      'reads', case when s.author = me then (select coalesce(jsonb_agg(jsonb_build_object('num', q.num, 'name', q.name, 'n', coalesce(r.n, 0)) order by q.name), '[]'::jsonb)
              from public.scene_tags t join public.players q on q.num = t.num left join public.scene_reads r on r.scene_id = t.scene_id and r.num = t.num
              where t.scene_id = s.id and t.num <> me) else '[]'::jsonb end,
      'replies', private.scene_replies(s.id)) order by s.start_s nulls last, s.id), '[]'::jsonb)
    into list
    from public.scenes s left join public.players p on p.num = s.author
    where s.match_id = p_match and private.can_see_scene(s.id, s.author, s.only_tagged);
  -- 내가 볼 수 없는 것도 적은 사실은 보인다(2027-01-02 사용자 결정). 시간과 누가 누구에게 남겼는지만, 나만 보기는 누가 남겼는지만. 본문과 댓글, 평가, 번호는 보내지 않는다.
  select coalesce(jsonb_agg(jsonb_build_object('start', x.start_s, 'by', x.by, 'to', coalesce(x.names, '[]'::jsonb), 'secret', x.secret) order by x.start_s nulls last, x.id), '[]'::jsonb)
    into others
    from (select s.id, s.start_s, s.secret, coalesce(p.name, '') as by,
            (select jsonb_agg(q.name order by q.name) from public.scene_tags t join public.players q on q.num = t.num where t.scene_id = s.id) as names
          from public.scenes s left join public.players p on p.num = s.author
          where s.match_id = p_match and not private.can_see_scene(s.id, s.author, s.only_tagged)) x;
  return jsonb_build_object('locked', false, 'others', others, 'login', true, 'canWrite', w, 'canReply', me is not null, 'total', jsonb_array_length(list), 'scenes', list);
end $function$;
-- 개수는 못 보는 것까지 센다. 팀이 얼마나 남기는지 보이게.
CREATE OR REPLACE FUNCTION public.scene_counts()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(jsonb_object_agg(x.match_id::text, x.c), '{}'::jsonb)
  from (select s.match_id, count(*) c from public.scenes s group by s.match_id) x
$function$;
notify pgrst, 'reload schema';
