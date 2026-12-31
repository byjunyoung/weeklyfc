-- 알림(2027-01-01). 받은 피드백, 내 피드백의 댓글, 내 티어 변경, 경기 일정 추가·변경·취소. 이름을 고른 팀원에게만 쌓인다.
-- 피드백과 댓글은 안 읽은 줄 하나에 모은다(ref = 경기 또는 피드백, refs = 새로 생긴 것들). 개수는 볼 때 세어 지운 것은 빠진다.
create table if not exists public.notices (
  id bigserial primary key,
  num int not null references public.players (num) on delete cascade on update cascade,
  kind text not null check (kind in ('feedback', 'reply', 'tier', 'plan')),
  ref bigint not null default 0,          -- tier 는 그때의 티어(1=S … 5=D). 다음에 견줄 기준이 된다
  refs bigint[] not null default '{}',
  title text not null default '',         -- tier·plan 의 글. 빈 tier 줄은 기준만 남긴 것이라 보이지 않는다
  at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notices_num on public.notices (num, at desc);
create unique index if not exists notices_open on public.notices (num, kind, ref) where read_at is null and kind in ('feedback', 'reply');
alter table public.notices enable row level security;
revoke all on public.notices from anon, authenticated;

create or replace function private.day_label(d date) returns text language sql immutable set search_path = '' as $$
  select to_char(d, 'FMMM"월" FMDD"일" ') || '(' || (array['일', '월', '화', '수', '목', '금', '토'])[extract(dow from d)::int + 1] || ')'
$$;

create or replace function private.notice_add(p_num int, p_kind text, p_ref bigint, p_item bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.members m where m.num = p_num) then return; end if;
  -- 피드백을 고치면 받는 사람을 지웠다 다시 넣는다. 이미 알린 것은 다시 알리지 않는다.
  if exists (select 1 from public.notices n where n.num = p_num and n.kind = p_kind and n.ref = p_ref and p_item = any (n.refs)) then return; end if;
  insert into public.notices as n (num, kind, ref, refs) values (p_num, p_kind, p_ref, array[p_item])
    on conflict (num, kind, ref) where read_at is null and kind in ('feedback', 'reply') do update set refs = n.refs || p_item, at = now();
end $$;

-- 알림이 잘못돼도 피드백과 댓글 등록은 막지 않는다.
create or replace function private.notice_tag() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s public.scenes;
begin
  select * into s from public.scenes where id = new.scene_id;
  if s.author is distinct from new.num then perform private.notice_add(new.num, 'feedback', s.match_id, s.id); end if;
  return null;
exception when others then return null;
end $$;
drop trigger if exists scene_tags_notice on public.scene_tags;
create trigger scene_tags_notice after insert on public.scene_tags for each row execute function private.notice_tag();

create or replace function private.notice_reply() returns trigger
language plpgsql security definer set search_path = '' as $$
declare w int;
begin
  for w in select s.author from public.scenes s where s.id = new.scene_id
           union select t.num from public.scene_tags t where t.scene_id = new.scene_id
           union select r.author from public.scene_replies r where r.id = new.parent_id loop
    if w is not null and w is distinct from new.author then perform private.notice_add(w, 'reply', new.scene_id, new.id); end if;
  end loop;
  return null;
exception when others then return null;
end $$;
drop trigger if exists scene_replies_notice on public.scene_replies;
create trigger scene_replies_notice after insert on public.scene_replies for each row execute function private.notice_reply();

-- 티어는 대결 한 판에도 오르내리니 하루 한 번만 견준다.
create or replace function private.notice_tiers() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; was bigint; names text[] := array['S', 'A', 'B', 'C', 'D'];
begin
  delete from public.notices where kind <> 'tier' and at < now() - interval '90 days';
  for r in select t.num, t.tier from private.tier_idx() t where exists (select 1 from public.members m where m.num = t.num) loop
    select n.ref into was from public.notices n where n.num = r.num and n.kind = 'tier' order by n.id desc limit 1;
    if was is null then
      insert into public.notices (num, kind, ref, read_at) values (r.num, 'tier', r.tier, now());
    elsif was <> r.tier then
      delete from public.notices where num = r.num and kind = 'tier' and read_at is null;
      insert into public.notices (num, kind, ref, title) values (r.num, 'tier', r.tier, format('내 티어가 %s에서 %s로 바뀌었습니다', names[was], names[r.tier]));
    end if;
  end loop;
end $$;

-- 캘린더를 다시 읽기 전(p_old)과 견줘 앞으로의 일정만 알린다. 때가 같으면 같은 일정이고, 번호가 같은데 때가 다르면 옮긴 일정이다(uid = 번호|시작 시각).
create or replace function private.notice_plan(p_old jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare now_ timestamp := now() at time zone 'Asia/Seoul'; r record;
begin
  for r in
    with o as (select split_part(x.uid, '|', 1) id, x.at, x.place from jsonb_to_recordset(p_old) x(uid text, at timestamp, place text)),
         n as (select split_part(s.uid, '|', 1) id, s.at, s.place from public.schedule s where s.uid is not null),
         gone as (select * from o where o.at > now_ and not exists (select 1 from n where n.at = o.at)),
         came as (select * from n where n.at > now_ and not exists (select 1 from o where o.at = n.at)),
         d as (
      select case when exists (select 1 from gone g where g.id = c.id) then 2 else 1 end k, c.at from came c
      union all
      select 2, n.at from n join o on o.at = n.at where n.at > now_ and o.place is distinct from n.place
      union all
      select 3, g.at from gone g where not exists (select 1 from came c where c.id = g.id))
    select d.k, count(*) c, min(d.at)::date as on_day from d group by d.k order by d.k
  loop
    insert into public.notices (num, kind, title)
      select m.num, 'plan', case when r.c = 1 then private.day_label(r.on_day) || ' 경기' || (array['가 추가되었습니다', ' 일정이 바뀌었습니다', '가 취소되었습니다'])[r.k]
        else '경기 일정 ' || r.c || '개가 ' || (array['추가되었습니다', '바뀌었습니다', '취소되었습니다'])[r.k] end
      from public.members m where m.num is not null;
  end loop;
end $$;

create or replace function private.sync_calendar() returns text
language plpgsql security definer set search_path = '' as $$
declare u text; r record; why text := ''; was jsonb;
begin
  select value into u from public.settings where key = 'calendar_url';
  if coalesce(u, '') = '' then return ''; end if;
  begin
    select h.status, h.content into r from extensions.http_get(u) h;
    if r.status <> 200 or r.content not like '%BEGIN:VCALENDAR%' then
      why := '캘린더를 읽지 못했습니다. 주소를 확인해 주세요';
    else
      select coalesce(jsonb_agg(jsonb_build_object('uid', s.uid, 'at', s.at, 'place', s.place)), '[]'::jsonb) into was from public.schedule s where s.uid is not null;
      delete from public.schedule where uid is not null;
      insert into public.schedule (uid, date, start_time, place, at, ends)
        select e.uid, e.at::date, private.time_label(e.at), e.place, e.at, e.ends from private.parse_ics(r.content) e
        where not e.repeats and e.at::date >= private.today_kst() - 365
        on conflict (uid) do nothing;
      if exists (select 1 from private.parse_ics(r.content) e where e.repeats) then why := '반복 일정은 읽지 못합니다. 날짜마다 따로 넣어 주세요'; end if;
      begin perform private.notice_plan(was); exception when others then null; end;   -- 알림이 잘못돼도 일정은 남긴다
    end if;
  exception when others then why := '캘린더에 연결하지 못했습니다';
  end;
  perform private.setting_put('calendar_note', why);
  return why;
end $$;

-- fresh: 경기마다 내가 아직 안 읽은 받은 피드백 수(NEW 표시).
create or replace function public.my_notices() returns jsonb
language sql stable security definer set search_path = '' as $$
  with me as (select private.my_num() num),
  x as (
    select n.id, n.kind, n.at, n.read_at is null fresh,
      case n.kind when 'feedback' then private.day_label(m.date) || ' 경기에 피드백 ' || f.c || '개'
                  when 'reply' then private.day_label(m.date) || ' 경기 피드백에 댓글 ' || r.c || '개' else n.title end title,
      case n.kind when 'feedback' then '/matches/scenes/?id=' || m.id || '&s=' || f.s
                  when 'reply' then '/matches/scenes/?id=' || m.id || '&s=' || n.ref
                  when 'tier' then '/squad/' || n.num || '/' else '/' end url
    from public.notices n
    left join lateral (select count(*) c, min(s.id) s from public.scenes s join public.scene_tags t on t.scene_id = s.id and t.num = n.num where n.kind = 'feedback' and s.id = any (n.refs)) f on true
    left join lateral (select count(*) c from public.scene_replies q where n.kind = 'reply' and q.id = any (n.refs) and not q.gone) r on true
    left join public.matches m on m.id = case n.kind when 'feedback' then n.ref when 'reply' then (select s.match_id from public.scenes s where s.id = n.ref) end
    where n.num = (select num from me) and (n.kind = 'plan' or (n.kind = 'tier' and n.title <> '') or f.c > 0 or r.c > 0)
    order by n.at desc, n.id desc limit 30)
  select jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'kind', x.kind, 'title', x.title, 'url', x.url, 'fresh', x.fresh,
      'date', to_char(x.at at time zone 'Asia/Seoul', 'YYYY-MM-DD')) order by x.at desc, x.id desc) from x), '[]'::jsonb),
    'fresh', coalesce((select jsonb_object_agg(y.match_id::text, y.c) from (
      select s.match_id, count(*) c from public.scenes s join public.scene_tags t on t.scene_id = s.id
      where t.num = (select num from me) and s.author is distinct from t.num
        and not exists (select 1 from public.scene_reads d where d.scene_id = s.id and d.num = t.num) group by s.match_id) y), '{}'::jsonb))
$$;

create or replace function public.read_notices() returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.notices set read_at = now() where num = private.my_num() and read_at is null;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.my_notices(), public.read_notices() from public;
grant execute on function public.my_notices(), public.read_notices() to anon, authenticated;

select private.notice_tiers();   -- 지금 티어를 기준으로 남긴다. 알림은 가지 않는다
select cron.schedule('notice-tiers', '0 11 * * *', 'select private.notice_tiers()');
notify pgrst, 'reload schema';
