-- 메모로 올릴 때 줄마다 @이름으로 태그한 사람이 다를 수 있어, 줄에 who 가 있으면 그것을 쓴다(2027-01-02). 없으면 전처럼 p_who. 나머지는 20270101970000_scene_add_mark.sql 과 같다.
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
    insert into public.scenes (match_id, author, start_s, end_s, body, mark)
      values (p_match, private.my_num(), (r ->> 'start')::int, (r ->> 'end')::int, btrim(r ->> 'body'), coalesce(r ->> 'mark', '')) returning id into i;
    perform private.tag_scene(i, case when jsonb_typeof(r -> 'who') = 'array' then array(select x::int from jsonb_array_elements_text(r -> 'who') x) else coalesce(p_who, '{}') end);
  end loop;
  return jsonb_build_object('ok', true, 'count', n);
end $$;
