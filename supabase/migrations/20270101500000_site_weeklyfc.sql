-- 포털 주소가 /weeklyfc/ 로 바뀌었다(2027-01-01). 알림 메일 속 링크만 새 주소로. 나머지는 20270101300000_mail_to.sql 과 같다.
create or replace function private.mail_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare k text; items jsonb; ids bigint[]; r record; site text := 'https://byjunyoung.github.io/weeklyfc';
begin
  if extract(hour from p_now at time zone 'Asia/Seoul') not between 8 and 21 then return 0; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'mail_key';
  if k is null then return 0; end if;
  with due as (
    select m.num, coalesce(m.mail_to, u.email) email, n.id, n.at, n.title, n.url
    from public.members m join auth.users u on u.id = m.user_id cross join lateral private.notice_rows(m.num) n
    where m.mail_on and coalesce(m.mail_to, u.email) like '%@%' and n.kind in ('feedback', 'reply') and n.read_at is null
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
revoke execute on function private.mail_due(timestamptz) from public, anon, authenticated;
