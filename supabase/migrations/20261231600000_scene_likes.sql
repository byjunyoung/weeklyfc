-- 피드백 좋아요와 랭킹, 등록 권한 개방(2026-12-31).
-- 좋아요는 피드백을 받은 사람이 누른다. 받는 사람을 정하지 않은 피드백은 볼 수 있는 팀원 모두가 누른다. 자기 글에는 못 누른다.
-- 랭킹은 받은 좋아요 수의 합이다. 점수를 따로 저장하지 않아 취소하거나 피드백을 지우면 저절로 빠진다.
create table if not exists public.scene_likes (
  scene_id bigint not null references public.scenes (id) on delete cascade,
  num int not null references public.players (num) on delete cascade on update cascade,
  created_at timestamptz not null default now(),
  primary key (scene_id, num)
);
alter table public.scene_likes enable row level security;
revoke all on public.scene_likes from anon, authenticated;

-- 등록은 이름을 고른 팀원 모두. memberships.can_write 는 더 보지 않는다(값은 남겨 둔다).
create or replace function private.can_write_scene() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_admin() or private.my_num() is not null
$$;

create or replace function private.can_like_scene(p_scene bigint, p_author int, p_only boolean) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.my_num() is not null and p_author is not null and p_author <> private.my_num() and private.can_see_scene(p_scene, p_author, p_only)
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
      'replies', private.scene_replies(s.id)) order by s.start_s nulls last, s.id), '[]'::jsonb)
    into list
    from public.scenes s left join public.players p on p.num = s.author
    where s.match_id = p_match and private.can_see_scene(s.id, s.author, s.only_tagged);
  return jsonb_build_object('locked', false, 'login', true, 'canWrite', w, 'canReply', me is not null, 'total', jsonb_array_length(list), 'scenes', list);
end $$;

-- 취소는 받는 사람이 바뀐 뒤에도 된다.
create or replace function public.like_scene(p_id bigint, p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.scenes;
begin
  if p_on is not true then
    delete from public.scene_likes where scene_id = p_id and num = private.my_num();
    return jsonb_build_object('ok', true);
  end if;
  select * into s from public.scenes where id = p_id;
  if s.id is null or not private.can_like_scene(s.id, s.author, s.only_tagged) then raise exception '받은 피드백에만 좋아요를 누를 수 있습니다'; end if;
  insert into public.scene_likes (scene_id, num) values (p_id, private.my_num()) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- 5위까지. 같은 점수는 같은 순위다.
create or replace function public.feedback_rank() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.my_num() is null and not private.is_admin() then '{"rows": []}'::jsonb else
    jsonb_build_object('rows', coalesce((select jsonb_agg(jsonb_build_object('rank', x.rank, 'num', x.num, 'name', x.name, 'score', x.score) order by x.rank, x.name)
      from (select p.num, p.name, count(*) score, rank() over (order by count(*) desc) rank
            from public.scene_likes k join public.scenes s on s.id = k.scene_id join public.players p on p.num = s.author
            group by p.num, p.name) x where x.rank <= 5), '[]'::jsonb)) end
$$;

revoke execute on function private.can_like_scene(bigint, int, boolean) from public, anon, authenticated;
revoke execute on function public.like_scene(bigint, boolean), public.feedback_rank() from public;
grant execute on function public.like_scene(bigint, boolean), public.feedback_rank() to anon, authenticated;
notify pgrst, 'reload schema';
