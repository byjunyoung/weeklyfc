-- 받은 피드백과 댓글을 메일로도 알린다(2027-01-01). 티어와 일정은 포털 알림에만 둔다. 메일에 피드백 글은 싣지 않는다.
-- 10분마다 보되, 등록이 이어지는 동안은 기다렸다가 한 사람에 한 통으로 모은다. 밤 10시부터 아침 8시까지는 아침으로 미룬다.
alter table public.members add column if not exists mail_on boolean not null default true;
alter table public.notices add column if not exists mailed_at timestamptz;
update public.notices set mailed_at = now();   -- 이미 있던 알림은 보내지 않는다

-- 한 사람의 알림 줄. 화면 목록과 메일이 같은 글을 쓴다.
create or replace function private.notice_rows(p_num int) returns table (id bigint, kind text, ref bigint, at timestamptz, read_at timestamptz, mailed_at timestamptz, title text, url text)
language sql stable security definer set search_path = '' as $$
  select n.id, n.kind, n.ref, n.at, n.read_at, n.mailed_at,
    case n.kind when 'feedback' then private.day_label(m.date) || ' 경기에 피드백 ' || f.c || '개'
                when 'reply' then private.day_label(m.date) || ' 경기 피드백에 댓글 ' || r.c || '개' else n.title end,
    case n.kind when 'feedback' then '/matches/scenes/?id=' || m.id || '&s=' || f.s
                when 'reply' then '/matches/scenes/?id=' || m.id || '&s=' || n.ref
                when 'tier' then '/squad/' || n.num || '/' else '/' end
  from public.notices n
  left join lateral (select count(*) c, min(s.id) s from public.scenes s join public.scene_tags t on t.scene_id = s.id and t.num = n.num where n.kind = 'feedback' and s.id = any (n.refs)) f on true
  left join lateral (select count(*) c from public.scene_replies q where n.kind = 'reply' and q.id = any (n.refs) and not q.gone) r on true
  left join public.matches m on m.id = case n.kind when 'feedback' then n.ref when 'reply' then (select s.match_id from public.scenes s where s.id = n.ref) end
  where n.num = p_num and (n.kind = 'plan' or (n.kind = 'tier' and n.title <> '') or f.c > 0 or r.c > 0)
$$;

create or replace function public.my_notices() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_num() num),
  x as (select n.* from me, private.notice_rows(me.num) n order by n.at desc, n.id desc limit 30)
  select jsonb_build_object(
    'mail', coalesce((select m.mail_on from public.members m where m.user_id = auth.uid()), false),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'url', x.url, 'fresh', x.read_at is null,
      'date', to_char(x.at at time zone 'Asia/Seoul', 'YYYY-MM-DD')) order by x.at desc, x.id desc) from x), '[]'::jsonb),
    'fresh', coalesce((select jsonb_object_agg(y.match_id::text, y.c) from (
      select s.match_id, count(*) c from public.scenes s join public.scene_tags t on t.scene_id = s.id
      where t.num = (select num from me) and s.author is distinct from t.num
        and not exists (select 1 from public.scene_reads d where d.scene_id = s.id and d.num = t.num) group by s.match_id) y), '{}'::jsonb))
$$;

create or replace function public.set_mail(p_on boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if private.my_num() is null then raise exception '로그인하고 이름을 고르면 바꿀 수 있습니다'; end if;
  update public.members set mail_on = coalesce(p_on, true) where user_id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.mail_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare k text; items jsonb; ids bigint[]; r record; site text := 'https://byjunyoung.github.io/weekly-fc';
begin
  if extract(hour from p_now at time zone 'Asia/Seoul') not between 8 and 21 then return 0; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'mail_key';
  if k is null then return 0; end if;
  with due as (
    select m.num, u.email, n.id, n.at, n.title, n.url
    from public.members m join auth.users u on u.id = m.user_id cross join lateral private.notice_rows(m.num) n
    where m.mail_on and u.email like '%@%' and n.kind in ('feedback', 'reply') and n.read_at is null
      and n.at > p_now - interval '1 day' and (n.mailed_at is null or n.mailed_at < n.at)),
  per as (
    select d.num, d.email, array_agg(d.id) ids, (array_agg(d.title order by d.at desc))[1] || case when count(*) > 1 then ' 외 ' || (count(*) - 1) || '건' else '' end subject,
      string_agg(d.title || E'\n' || site || d.url, E'\n\n' order by d.at desc) body
    from due d group by d.num, d.email having max(d.at) < p_now - interval '10 minutes' order by min(d.at) limit 20)
  select jsonb_agg(jsonb_build_object('num', per.num, 'to', per.email, 'subject', '[WEEKLY FC] ' || per.subject,
      'text', per.body || E'\n\n메일을 그만 받으려면 포털 오른쪽 위 알림 창에서 「메일로 받기」를 끄면 됩니다.')),
    (select array_agg(i) from per p, unnest(p.ids) i)
    into items, ids from per;
  if items is null then return 0; end if;
  update public.notices set mailed_at = p_now where id = any (ids);
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '30000');
    select h.status, h.content into r from extensions.http(('POST', 'https://irltzwgijbbodkgzmnrc.supabase.co/functions/v1/mail',
      array[extensions.http_header('Authorization', 'Bearer ' || k)], 'application/json', items::text)::extensions.http_request) h;
    -- 안 보낸 것이 확실할 때만 다음 차례에 다시 보낸다. 답을 못 받았으면 보냈을 수 있어 되풀이하지 않는다.
    if r.status = 200 then update public.notices set mailed_at = null where id = any (ids) and num in (select f::int from jsonb_array_elements_text(r.content::jsonb -> 'failed') f);
    else update public.notices set mailed_at = null where id = any (ids); raise warning '메일 함수가 % 로 답했습니다', r.status; end if;
  exception when others then raise warning '메일을 보내지 못했습니다: %', sqlerrm;
  end;
  return jsonb_array_length(items);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.set_mail(boolean) from public;
grant execute on function public.set_mail(boolean) to anon, authenticated;
select cron.schedule('mail-due', '*/10 * * * *', 'select private.mail_due()');
notify pgrst, 'reload schema';
