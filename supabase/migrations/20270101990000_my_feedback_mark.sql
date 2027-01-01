-- 받은 피드백 목록에 평가(잘한 장면·아쉬운 장면·질문)를 같이 준다(2027-01-01). 나머지는 20270101800000_posts.sql 과 같다.
create or replace function public.my_feedback_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with x as (
    select s.id, s.match_id, m.date, s.start_s, s.body, s.mark, coalesce(p.name, '') as by,
      not exists (select 1 from public.scene_reads d where d.scene_id = s.id and d.num = t.num) as fresh
    from public.scene_tags t join public.scenes s on s.id = t.scene_id join public.matches m on m.id = s.match_id
      left join public.players p on p.num = s.author
    where t.num = private.my_num() and s.author is distinct from t.num)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'match', x.match_id, 'date', x.date, 'start', x.start_s, 'body', x.body, 'mark', x.mark, 'by', x.by, 'fresh', x.fresh)
    order by x.fresh desc, x.date desc, x.match_id desc, x.start_s nulls last, x.id), '[]'::jsonb) from x
$$;
