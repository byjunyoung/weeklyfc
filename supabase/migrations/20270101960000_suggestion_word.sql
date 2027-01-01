-- 「건의함」을 「의견」으로(2027-01-01 사용자 결정). 메일 제목 말고는 20270101950000_suggestions.sql 과 같다.
create or replace function private.suggestion_mail_due(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare k text; items jsonb; ids bigint[]; r record;
begin
  if extract(hour from p_now at time zone 'Asia/Seoul') not between 8 and 21 then return 0; end if;
  select decrypted_secret into k from vault.decrypted_secrets where name = 'mail_key';
  if k is null then return 0; end if;
  with boss as (
    select distinct coalesce(m.mail_to, u.email) email
    from public.members m join auth.users u on u.id = m.user_id
    where coalesce(m.mail_to, u.email) like '%@%' and exists (
      select 1 from public.settings s, unnest(string_to_array(s.value, ',')) e
      where s.key = 'admin_emails' and btrim(e) <> '' and lower(btrim(e)) in (lower(coalesce(u.email, '')), lower(m.email)))),
  due as (select * from public.suggestions s where s.mailed_at is null and s.day > (p_now at time zone 'Asia/Seoul')::date - 7 order by s.id limit 10)
  select jsonb_agg(jsonb_build_object('num', d.id, 'to', b.email, 'subject', '[WEEKLY FC] 의견: ' || coalesce(regexp_replace(d.name, '[[:cntrl:]]', ' ', 'g'), '익명'), 'text', d.body) order by d.id),
    array_agg(distinct d.id) into items, ids from due d cross join boss b;
  if items is null then return 0; end if;
  update public.suggestions set mailed_at = p_now where id = any (ids);
  begin
    perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '30000');
    select h.status, h.content into r from extensions.http(('POST', 'https://irltzwgijbbodkgzmnrc.supabase.co/functions/v1/mail',
      array[extensions.http_header('Authorization', 'Bearer ' || k)], 'application/json', items::text)::extensions.http_request) h;
    -- 안 보낸 것이 확실할 때만 다음 차례에 다시 보낸다.
    if r.status = 200 then update public.suggestions set mailed_at = null where id = any (ids) and id in (select f::bigint from jsonb_array_elements_text(r.content::jsonb -> 'failed') f);
    else update public.suggestions set mailed_at = null where id = any (ids); raise warning '메일 함수가 % 로 답했습니다', r.status; end if;
  exception when others then raise warning '의견 메일을 보내지 못했습니다: %', sqlerrm;
  end;
  return jsonb_array_length(items);
end $$;
revoke execute on function private.suggestion_mail_due(timestamptz) from public, anon, authenticated;
