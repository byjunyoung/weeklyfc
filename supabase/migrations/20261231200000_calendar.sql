-- 구글 「위클리」 캘린더의 경기 일정을 한 시간마다 읽어 온다(2026-12-31). 읽기만 한다.
-- 비공개 iCal 주소는 settings 에만 있고 화면으로 내보내지 않는다. 시간이 있는 일정만 경기로 본다(종일 일정은 모임 등).
create extension if not exists http with schema extensions;

create table if not exists public.schedule (
  uid text primary key, date date not null, start_time text not null default '', place text not null default '');
alter table public.schedule enable row level security;
revoke all on public.schedule from anon, authenticated;

-- iCal 글 → 일정 줄. 반복 일정은 풀지 않고 표시만 한다.
create or replace function private.parse_ics(p_text text)
returns table (uid text, at timestamp, place text, repeats boolean)
language plpgsql immutable set search_path = '' as $$
declare block text; body text; st text[]; summary text; loc text; t timestamp;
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
    -- 제목이 「WEEKLY FC - 모란공원」 꼴이면 뒤쪽이 구장. 아니면 장소 칸의 첫 마디
    place := left(btrim(case when summary ~ '\s[-–]\s' then regexp_replace(summary, '^.*\s[-–]\s+', '') else split_part(loc, ',', 1) end), 40);
    repeats := block ~ E'\nRRULE';
    return next;
  end loop;
end $$;

create or replace function private.time_label(t timestamp) returns text
language sql immutable set search_path = '' as $$
  select to_char(t, 'HH24') || '시' || case when extract(minute from t) > 0 then ' ' || to_char(t, 'MI') || '분' else '' end
$$;

create or replace function private.setting_put(k text, v text) returns void
language sql security definer set search_path = '' as $$
  insert into public.settings (key, value) values (k, v) on conflict (key) do update set value = excluded.value
$$;

-- 주소를 읽어 일정 표를 통째로 바꾼다. 실패하면 있던 일정은 그대로 두고 이유만 남긴다.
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
      insert into public.schedule (uid, date, start_time, place)
        select e.uid, e.at::date, private.time_label(e.at), e.place from private.parse_ics(r.content) e
        where not e.repeats and e.at::date >= private.today_kst() - 1
        on conflict (uid) do nothing;
      if exists (select 1 from private.parse_ics(r.content) e where e.repeats) then why := '반복 일정은 읽지 못합니다. 날짜마다 따로 넣어 주세요'; end if;
    end if;
  exception when others then why := '캘린더에 연결하지 못했습니다';
  end;
  perform private.setting_put('calendar_note', why);
  return why;
end $$;

create or replace function private.calendar_view() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'connected', exists (select 1 from public.settings where key = 'calendar_url' and value <> ''),
    'note', coalesce((select value from public.settings where key = 'calendar_note'), ''),
    'count', (select count(*) from public.schedule where date >= private.today_kst()))
$$;
create or replace function public.calendar_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin perform private.require_admin(); return private.calendar_view(); end $$;

-- 주소 연결(관리자). 구글 비공개 주소만 받는다. 못 읽는 주소면 저장하지 않는다.
create or replace function public.set_calendar(p_url text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u text := btrim(coalesce(p_url, '')); why text;
begin
  perform private.require_admin();
  if u !~ '^https://calendar\.google\.com/calendar/ical/[A-Za-z0-9%@._-]+/(private-[a-z0-9]+|public)/basic\.ics$' then
    raise exception '구글 캘린더의 iCal 형식 주소를 넣어 주세요';
  end if;
  perform private.setting_put('calendar_url', u);
  why := private.sync_calendar();
  if why like '캘린더%' then raise exception '%', why; end if;   -- 되돌려져서 옛 주소가 남는다
  return private.calendar_view();
end $$;

create or replace function private.schedule_rows() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', to_char(s.date, 'YYYY-MM-DD'), 'time', s.start_time, 'place', s.place) order by s.date, s.start_time), '[]'::jsonb)
  from public.schedule s where s.date >= private.today_kst()
$$;
create or replace function public.get_all() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then private.all_data(false) || jsonb_build_object('schedule', private.schedule_rows()) else private.limited_data() end
$$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.get_all(), public.calendar_state(), public.set_calendar(text) from public;
grant execute on function public.get_all(), public.calendar_state(), public.set_calendar(text) to anon, authenticated;
select cron.schedule('sync-calendar', '7 * * * *', 'select private.sync_calendar()');
notify pgrst, 'reload schema';
