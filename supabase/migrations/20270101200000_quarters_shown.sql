-- 경기 화면의 「쿼터」 버튼이 읽게 쿼터 시작 시각을 경기 줄에 싣는다(2027-01-01).
create or replace function private.match_rows(p_limit int) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', m.id, 'date', to_char(m.date, 'YYYY-MM-DD'), 'lineup', m.lineup, 'video', m.video_url, 'quarters', m.quarters,
      'opponent', m.opponent, 'score_us', m.score_us, 'score_them', m.score_them, 'time', m.start_time, 'place', m.place,
      'tally', coalesce((select jsonb_object_agg(v.target::text, v.c)
                         from (select target, count(*) c from public.potm_votes where match_id = m.id group by target) v), '{}'::jsonb),
      'voters', (select count(*) from public.potm_votes where match_id = m.id)
    ) order by m.date desc, m.id desc), '[]'::jsonb)
  from (select * from public.matches order by date desc, id desc limit greatest(p_limit, 300)) m
$$;
revoke execute on function private.match_rows(int) from public, anon, authenticated;
notify pgrst, 'reload schema';
