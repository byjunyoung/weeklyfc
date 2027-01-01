-- 받지 않은 피드백은 시간과 누가 누구에게 남겼는지만 팀원에게 보인다(2027-01-01 사용자 결정). 나머지는 20261231800000_scene_reads.sql 과 같다.
create or replace function public.match_scenes(p_match bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me int; adm boolean; w boolean; total int; list jsonb; others jsonb;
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
  -- 내가 볼 수 없는 것은 시간과 누가 누구에게 남겼는지만. 본문과 댓글, 평가, 번호는 보내지 않는다.
  select coalesce(jsonb_agg(jsonb_build_object('start', x.start_s, 'by', x.by, 'to', x.names) order by x.start_s nulls last, x.id), '[]'::jsonb)
    into others
    from (select s.id, s.start_s, coalesce(p.name, '') as by,
            (select jsonb_agg(q.name order by q.name) from public.scene_tags t join public.players q on q.num = t.num where t.scene_id = s.id) as names
          from public.scenes s left join public.players p on p.num = s.author
          where s.match_id = p_match and not private.can_see_scene(s.id, s.author, s.only_tagged)) x
    where x.names is not null;
  return jsonb_build_object('locked', false, 'others', others, 'login', true, 'canWrite', w, 'canReply', me is not null, 'total', jsonb_array_length(list), 'scenes', list);
end $$;
notify pgrst, 'reload schema';
