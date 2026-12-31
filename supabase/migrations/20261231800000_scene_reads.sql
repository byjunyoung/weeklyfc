-- 피드백 읽음 횟수(2026-12-31). 받은 사람은 제 횟수를, 쓴 사람은 받은 사람별 횟수를 본다. 관리자에게도 따로 보이지 않는다.
-- n 은 4 에서 멈춘다(화면의 3+). 더 자세히 남길 까닭이 없다.
create table if not exists public.scene_reads (
  scene_id bigint not null references public.scenes (id) on delete cascade,
  num int not null references public.players (num) on delete cascade on update cascade,
  n smallint not null default 1 check (n between 1 and 4),
  last_at timestamptz not null default now(),
  primary key (scene_id, num)
);
alter table public.scene_reads enable row level security;
revoke all on public.scene_reads from anon, authenticated;

-- 받은 피드백인가 — 나를 고른 것, 또는 아무도 고르지 않은 전체 공개. 내가 쓴 것은 아니다.
create or replace function private.got_scene(p_scene bigint, p_author int, p_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_num() is not null and p_author is distinct from private.my_num() and private.can_see_scene(p_scene, p_author, p_only)
    and (exists (select 1 from public.scene_tags t where t.scene_id = p_scene and t.num = private.my_num())
      or (not p_only and not exists (select 1 from public.scene_tags t where t.scene_id = p_scene)))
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
  return jsonb_build_object('locked', false, 'login', true, 'canWrite', w, 'canReply', me is not null, 'total', jsonb_array_length(list), 'scenes', list);
end $$;

-- 한 번 읽음. 창 둘이 겹쳐 보내도 한 번이 되게 10초 안의 것은 세지 않는다.
create or replace function public.read_scene(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.scenes; c int;
begin
  select * into s from public.scenes where id = p_id;
  if s.id is null or not private.got_scene(s.id, s.author, s.only_tagged) then raise exception '받은 피드백이 아닙니다'; end if;
  insert into public.scene_reads as r (scene_id, num) values (p_id, private.my_num())
    on conflict (scene_id, num) do update set n = least(r.n + 1, 4), last_at = now() where r.last_at < now() - interval '10 seconds';
  select n into c from public.scene_reads where scene_id = p_id and num = private.my_num();
  return jsonb_build_object('n', c);
end $$;

revoke execute on function private.got_scene(bigint, int, boolean) from public, anon, authenticated;
revoke execute on function public.read_scene(bigint) from public;
grant execute on function public.read_scene(bigint) to anon, authenticated;
notify pgrst, 'reload schema';
