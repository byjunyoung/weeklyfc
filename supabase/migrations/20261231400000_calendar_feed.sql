-- 팀원이 자기 캘린더 앱에 경기 일정을 구독한다(2026-12-31). 주소는 사람마다 다르고, 이름 연결이 풀리면 일정이 비워진다.
-- 구글 비공개 주소는 나눠 주지 않는다. 구독한 앱에서 지난 경기가 사라지지 않게 1년 치를 둔다(홈은 오늘 이후만 쓴다).
alter table public.schedule add column if not exists at timestamp, add column if not exists ends timestamp;
alter table public.members add column if not exists cal_key uuid not null default gen_random_uuid() unique;

drop function private.parse_ics(text);
create or replace function private.parse_ics(p_text text)
returns table (uid text, at timestamp, ends timestamp, place text, repeats boolean)
language plpgsql immutable set search_path = '' as $$
declare block text; body text; st text[]; en text[]; summary text; loc text; t timestamp;
begin
  body := regexp_replace(replace(p_text, E'\r', ''), E'\n[ \t]', '', 'g');   -- 접힌 줄 잇기
  for block in select x from regexp_split_to_table(body, E'\nBEGIN:VEVENT\n') with ordinality s(x, i) where i > 1 loop
    block := E'\n' || split_part(block, E'\nEND:VEVENT', 1) || E'\n';
    continue when block ~ E'\nSTATUS:CANCELLED\n';
    st := regexp_match(block, E'\nDTSTART(?:;[^:\n]*)?:(\\d{8}T\\d{6})(Z?)\n');
    continue when st is null;
    t := to_timestamp(st[1], 'YYYYMMDD"T"HH24MISS')::timestamp;
    if st[2] = 'Z' then t := (t at time zone 'UTC') at time zone 'Asia/Seoul'; end if;
    summary := coalesce(substring(block from E'\nSUMMARY(?:;[^:\n]*)?:([^\n]*)'), '');
    loc := coalesce(substring(block from E'\nLOCATION(?:;[^:\n]*)?:([^\n]*)'), '');
    summary := regexp_replace(replace(replace(summary, '\n', ' '), '\N', ' '), '\\([,;\\])', '\1', 'g');
    loc := regexp_replace(replace(replace(loc, '\n', ', '), '\N', ', '), '\\([,;\\])', '\1', 'g');
    uid := coalesce(substring(block from E'\nUID:([^\n]*)'), '') || '|' || st[1];
    at := t;
    en := regexp_match(block, E'\nDTEND(?:;[^:\n]*)?:(\\d{8}T\\d{6})(Z?)\n');
    ends := to_timestamp(en[1], 'YYYYMMDD"T"HH24MISS')::timestamp;
    if en[2] = 'Z' then ends := (ends at time zone 'UTC') at time zone 'Asia/Seoul'; end if;
    if ends is null or ends <= t then ends := t + interval '2 hours'; end if;
    -- 제목이 「WEEKLY FC - 모란공원」 꼴이면 뒤쪽이 구장. 아니면 장소 칸의 첫 마디
    place := left(btrim(case when summary ~ '\s[-–]\s' then regexp_replace(summary, '^.*\s[-–]\s+', '') else split_part(loc, ',', 1) end), 40);
    repeats := block ~ E'\nRRULE';
    return next;
  end loop;
end $$;

create or replace function private.sync_calendar() returns text
language plpgsql security definer set search_path = '' as $$
declare u text; r record; why text := '';
begin
  select value into u from public.settings where key = 'calendar_url';
  if coalesce(u, '') = '' then return ''; end if;
  begin
    select h.status, h.content into r from extensions.http_get(u) h;
    if r.status <> 200 or r.content not like '%BEGIN:VCALENDAR%' then
      why := '캘린더를 읽지 못했습니다. 주소를 확인해 주세요';
    else
      delete from public.schedule where uid is not null;
      insert into public.schedule (uid, date, start_time, place, at, ends)
        select e.uid, e.at::date, private.time_label(e.at), e.place, e.at, e.ends from private.parse_ics(r.content) e
        where not e.repeats and e.at::date >= private.today_kst() - 365
        on conflict (uid) do nothing;
      if exists (select 1 from private.parse_ics(r.content) e where e.repeats) then why := '반복 일정은 읽지 못합니다. 날짜마다 따로 넣어 주세요'; end if;
    end if;
  exception when others then why := '캘린더에 연결하지 못했습니다';
  end;
  perform private.setting_put('calendar_note', why);
  return why;
end $$;

create or replace function public.my_calendar() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('key', (select m.cal_key from public.members m where m.user_id = auth.uid()))
$$;

-- 캘린더 앱은 로그인할 수 없으니 주소에 든 키로 알아본다. 형식(text/calendar)을 직접 정하려고 */* 를 돌려준다.
create domain public."*/*" as bytea;
create or replace function public.calendar_feed(k uuid) returns public."*/*"
language plpgsql stable security definer set search_path = '' as $$
declare body text;
begin
  perform set_config('response.headers', '[{"Content-Type": "text/calendar; charset=utf-8"}, {"Cache-Control": "private, max-age=900"}]', true);
  select string_agg(concat_ws(E'\r\n', 'BEGIN:VEVENT', 'UID:' || md5(s.uid) || '@weekly-fc', 'DTSTAMP:' || to_char(s.at - interval '9 hours', 'YYYYMMDD"T"HH24MISS"Z"'),
      'DTSTART:' || to_char(s.at - interval '9 hours', 'YYYYMMDD"T"HH24MISS"Z"'), 'DTEND:' || to_char(s.ends - interval '9 hours', 'YYYYMMDD"T"HH24MISS"Z"'),
      'SUMMARY:WEEKLY FC', 'LOCATION:' || regexp_replace(s.place, '([,;\\])', '\\\1', 'g'), 'END:VEVENT') || E'\r\n', '' order by s.at) into body
    from public.schedule s where s.at is not null and exists (select 1 from public.members m where m.cal_key = k);
  return convert_to(E'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//weekly-fc//portal//KO\r\nX-WR-CALNAME:WEEKLY FC\r\nX-WR-TIMEZONE:Asia/Seoul\r\nREFRESH-INTERVAL;VALUE=DURATION:PT6H\r\nX-PUBLISHED-TTL:PT6H\r\n'
    || coalesce(body, '') || E'END:VCALENDAR\r\n', 'UTF8');
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.my_calendar(), public.calendar_feed(uuid) from public;
grant execute on function public.my_calendar(), public.calendar_feed(uuid) to anon, authenticated;
select private.sync_calendar();
notify pgrst, 'reload schema';
