-- 건의함(2027-01-01). 팀원이 홈페이지 개선이나 구단 운영 의견을 적으면 관리자에게 메일로 간다.
-- 익명이면 누가 썼는지 어디에도 적지 않는다. 시각으로 짐작하지 못하게 날짜만 남긴다.
create table if not exists public.suggestions (
  id bigserial primary key,
  num int references public.players (num) on delete set null on update cascade,
  name text,                         -- 쓴 때의 이름. 익명이면 비어 있다
  anon boolean not null,
  body text not null,
  day date not null default (now() at time zone 'Asia/Seoul')::date,
  mailed_at timestamptz,
  check (not anon or (num is null and name is null))
);
alter table public.suggestions enable row level security;
revoke all on public.suggestions from public, anon, authenticated;
revoke all on sequence public.suggestions_id_seq from public, anon, authenticated;

create or replace function public.add_suggestion(p_body text, p_anon boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b text := btrim(coalesce(p_body, ''), E' \n\r\t'); a boolean := coalesce(p_anon, false); me int := private.my_num();
  today date := (now() at time zone 'Asia/Seoul')::date; cap int := case when a then 30 else 10 end;
begin
  if not private.is_member() then raise exception '로그인하고 이름을 고르면 쓸 수 있습니다'; end if;
  if b = '' then raise exception '내용을 적어 주세요'; end if;
  if length(b) > 2000 then raise exception '2000자까지 적을 수 있습니다'; end if;
  -- 메일이 쏟아지지 않게 하루치를 막는다. 익명은 누구인지 모르므로 모두 합쳐 센다.
  if (select count(*) from public.suggestions s where s.day = today and s.anon = a and (a or s.num is not distinct from me)) >= cap
    then raise exception '오늘은 더 등록할 수 없습니다. 내일 다시 적어 주세요'; end if;
  insert into public.suggestions (num, name, anon, body)
    values (case when a then null else me end, case when a then null else coalesce((select p.name from public.players p where p.num = me), '관리자') end, a, b);
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.add_suggestion(text, boolean) from public, anon;
grant execute on function public.add_suggestion(text, boolean) to authenticated;

-- 아직 안 보낸 건의를 관리자에게 한 건에 한 통씩. 받는 주소는 알림 메일과 같다. 밤에는 아침으로 미룬다(mail_due 와 같음).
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
  select jsonb_agg(jsonb_build_object('num', d.id, 'to', b.email, 'subject', '[WEEKLY FC] 건의: ' || coalesce(regexp_replace(d.name, '[[:cntrl:]]', ' ', 'g'), '익명'), 'text', d.body) order by d.id),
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
  exception when others then raise warning '건의 메일을 보내지 못했습니다: %', sqlerrm;
  end;
  return jsonb_array_length(items);
end $$;
revoke execute on function private.suggestion_mail_due(timestamptz) from public, anon, authenticated;
select cron.schedule('suggestion-mail-due', '*/10 * * * *', 'select private.suggestion_mail_due()');
notify pgrst, 'reload schema';
