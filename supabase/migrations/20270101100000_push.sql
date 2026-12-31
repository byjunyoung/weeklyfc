-- 폰 푸시(2027-01-01). 알림을 켠 기기를 담아 두고, 1분마다 안 읽은 새 알림이 있으면 Edge Function(push)에 넘긴다.
-- 밤 10시부터 아침 8시까지는 모아 두었다가 아침에 보낸다. 푸시에 피드백 글은 싣지 않는다.
create table if not exists public.push_devices (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  num int not null references public.players (num) on delete cascade on update cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);
create index if not exists push_devices_num on public.push_devices (num);
alter table public.push_devices enable row level security;
revoke all on public.push_devices from anon, authenticated;
alter table public.notices add column if not exists pushed_at timestamptz;
update public.notices set pushed_at = now();   -- 이미 있던 알림은 보내지 않는다

-- 한 사람의 알림 줄. 화면 목록과 푸시가 같은 글을 쓴다.
create or replace function private.notice_rows(p_num int) returns table (id bigint, kind text, ref bigint, at timestamptz, read_at timestamptz, pushed_at timestamptz, title text, url text)
language sql stable security definer set search_path = '' as $$
  select n.id, n.kind, n.ref, n.at, n.read_at, n.pushed_at,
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
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'url', x.url, 'fresh', x.read_at is null,
      'date', to_char(x.at at time zone 'Asia/Seoul', 'YYYY-MM-DD')) order by x.at desc, x.id desc) from x), '[]'::jsonb),
    'fresh', coalesce((select jsonb_object_agg(y.match_id::text, y.c) from (
      select s.match_id, count(*) c from public.scenes s join public.scene_tags t on t.scene_id = s.id
      where t.num = (select num from me) and s.author is distinct from t.num
        and not exists (select 1 from public.scene_reads d where d.scene_id = s.id and d.num = t.num) group by s.match_id) y), '{}'::jsonb))
$$;

-- 브라우저 회사의 푸시 서버 주소만 받는다. 같은 기기에서 다른 사람이 켜면 그 사람 것이 된다.
create or replace function public.push_on(p_endpoint text, p_p256dh text, p_auth text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me int := private.my_num();
begin
  if me is null then raise exception '로그인하고 이름을 고르면 알림을 켤 수 있습니다'; end if;
  if p_endpoint is null or p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)/' then
    raise exception '이 브라우저는 알림을 지원하지 않습니다'; end if;
  insert into public.push_devices as d (endpoint, num, p256dh, auth) values (p_endpoint, me, p_p256dh, p_auth)
    on conflict (endpoint) do update set num = me, p256dh = excluded.p256dh, auth = excluded.auth;
  delete from public.push_devices where endpoint in (select endpoint from public.push_devices where num = me order by created_at desc offset 10);
  return jsonb_build_object('ok', true);
end $$;

-- 주소는 그 기기만 아는 긴 값이라 로그아웃한 뒤에도 끌 수 있게 둔다.
create or replace function public.push_off(p_endpoint text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.push_devices where endpoint = p_endpoint;
  return jsonb_build_object('ok', true);
end $$;

create or replace function private.push_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare k text; items jsonb; ids bigint[]; r record;
begin
  if extract(hour from p_now at time zone 'Asia/Seoul') not between 8 and 21 then return 0; end if;
  if not exists (select 1 from public.notices n join public.push_devices d on d.num = n.num
                 where n.read_at is null and n.at > p_now - interval '1 day' and (n.pushed_at is null or n.pushed_at < n.at)) then return 0; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'push_key';
  if k is null then return 0; end if;
  select jsonb_agg(jsonb_build_object('endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth, 'title', n.title, 'url', n.url, 'tag', n.kind || n.ref)), array_agg(distinct n.id)
    into items, ids
    from (select distinct num from public.push_devices) p cross join lateral private.notice_rows(p.num) n join public.push_devices d on d.num = p.num
    where n.read_at is null and n.at > p_now - interval '1 day' and (n.pushed_at is null or n.pushed_at < n.at);
  if items is null then return 0; end if;
  update public.notices set pushed_at = p_now where id = any (ids);   -- 보내기가 실패해도 되풀이하지 않는다. 포털 목록에는 남는다
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '20000');
    select h.status, h.content into r from extensions.http(('POST', 'https://irltzwgijbbodkgzmnrc.supabase.co/functions/v1/push',
      array[extensions.http_header('Authorization', 'Bearer ' || k)], 'application/json', items::text)::extensions.http_request) h;
    if r.status = 200 then delete from public.push_devices where endpoint in (select jsonb_array_elements_text(r.content::jsonb -> 'gone'));
    else raise warning '푸시 함수가 % 로 답했습니다', r.status; end if;
  exception when others then raise warning '푸시를 보내지 못했습니다: %', sqlerrm;
  end;
  return jsonb_array_length(items);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.push_on(text, text, text), public.push_off(text) from public;
grant execute on function public.push_on(text, text, text), public.push_off(text) to anon, authenticated;
select cron.schedule('push-due', '* * * * *', 'select private.push_due()');
notify pgrst, 'reload schema';
