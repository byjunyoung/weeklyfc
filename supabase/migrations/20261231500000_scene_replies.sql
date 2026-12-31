-- 피드백에 다는 댓글과 답글 한 단계(2026-12-31). 그 피드백을 볼 수 있는 팀원만 보고 쓴다. 피드백을 지우면 같이 지워진다.
-- 답글이 있는 댓글을 지우면 글만 비우고 자리는 남긴다(gone). 마지막 답글까지 지우면 자리도 없앤다.
create table if not exists public.scene_replies (
  id bigserial primary key,
  scene_id bigint not null references public.scenes (id) on delete cascade,
  parent_id bigint references public.scene_replies (id) on delete cascade,
  author int references public.players (num) on delete set null on update cascade,
  body text not null check (char_length(body) <= 300),
  gone boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists scene_replies_scene on public.scene_replies (scene_id);
create index if not exists scene_replies_parent on public.scene_replies (parent_id);
alter table public.scene_replies enable row level security;
revoke all on public.scene_replies from anon, authenticated;

create or replace function private.scene_replies(p_scene bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'parent', r.parent_id, 'by', case when r.gone then '' else coalesce(p.name, '') end, 'body', r.body, 'gone', r.gone,
      'date', to_char(r.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD'), 'mine', not r.gone and (private.is_admin() or coalesce(r.author = private.my_num(), false))) order by r.id), '[]'::jsonb)
  from public.scene_replies r left join public.players p on p.num = r.author where r.scene_id = p_scene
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
              from public.scene_tags t join public.players q on q.num = t.num where t.scene_id = s.id),
      'replies', private.scene_replies(s.id)) order by s.start_s nulls last, s.id), '[]'::jsonb)
    into list
    from public.scenes s left join public.players p on p.num = s.author
    where s.match_id = p_match and private.can_see_scene(s.id, s.author, s.only_tagged);
  return jsonb_build_object('locked', false, 'login', true, 'canWrite', w, 'canReply', me is not null, 'total', jsonb_array_length(list), 'scenes', list);
end $$;

create or replace function public.add_reply(p_scene bigint, p_body text, p_parent bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.scenes; b text := btrim(coalesce(p_body, ''), E' \t\r\n');
begin
  if private.my_num() is null then raise exception '로그인하고 이름을 고르면 댓글을 등록할 수 있습니다'; end if;
  select * into s from public.scenes where id = p_scene for update;   -- 동시에 등록해도 개수 제한이 지켜지게 한 줄로 세운다
  if s.id is null or not private.can_see_scene(s.id, s.author, s.only_tagged) then raise exception '그 피드백이 없습니다'; end if;
  if b = '' then raise exception '내용을 넣어 주세요'; end if;
  if char_length(b) > 300 then raise exception '댓글은 300자까지입니다'; end if;
  if p_parent is not null and not exists (select 1 from public.scene_replies r where r.id = p_parent and r.scene_id = p_scene and r.parent_id is null and not r.gone) then
    raise exception '답글을 달 댓글이 없습니다'; end if;
  if (select count(*) from public.scene_replies where scene_id = p_scene) >= 200 then raise exception '피드백 하나에 댓글은 200개까지입니다'; end if;
  insert into public.scene_replies (scene_id, parent_id, author, body) values (p_scene, p_parent, private.my_num(), b);
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.delete_reply(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.scene_replies;
begin
  select * into r from public.scene_replies where id = p_id and not gone;
  if r.id is null or not (private.is_admin() or coalesce(r.author = private.my_num(), false)) then raise exception '지울 수 있는 댓글이 아닙니다'; end if;
  perform 1 from public.scenes where id = r.scene_id for update;
  if exists (select 1 from public.scene_replies where parent_id = p_id) then
    update public.scene_replies set body = '', gone = true where id = p_id;
  else
    delete from public.scene_replies where id = p_id;
    delete from public.scene_replies x where x.id = r.parent_id and x.gone and not exists (select 1 from public.scene_replies y where y.parent_id = x.id);
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function private.scene_replies(bigint) from public, anon, authenticated;
revoke execute on function public.add_reply(bigint, text, bigint), public.delete_reply(bigint) from public;
grant execute on function public.add_reply(bigint, text, bigint), public.delete_reply(bigint) to anon, authenticated;
notify pgrst, 'reload schema';
