-- 댓글을 한 줄기 스레드로(2026-12-31). 화면에 등번호와 시각이 필요해 두 값을 더 보낸다. 저장된 댓글은 그대로다.
create or replace function private.scene_replies(p_scene bigint) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'parent', r.parent_id, 'by', case when r.gone then '' else coalesce(p.name, '') end, 'body', r.body, 'gone', r.gone,
      'jersey', case when r.gone then null else p.jersey end, 'pos', case when r.gone then '' else coalesce(p.pos, '') end,
      'date', to_char(r.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD'), 'time', to_char(r.created_at at time zone 'Asia/Seoul', 'HH24:MI'),
      'mine', not r.gone and (private.is_admin() or coalesce(r.author = private.my_num(), false))) order by r.id), '[]'::jsonb)
  from public.scene_replies r left join public.players p on p.num = r.author where r.scene_id = p_scene
$$;
notify pgrst, 'reload schema';
