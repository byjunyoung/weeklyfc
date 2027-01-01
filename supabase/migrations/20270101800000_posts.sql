-- 공지와 내 피드백 모아보기(2027-01-01). 공지는 관리자가 쓰고 팀원만 읽는다. 메일로는 보내지 않고 상단 알림에만 남긴다.
create table if not exists public.posts (
  id bigserial primary key,
  title text not null,
  body text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create table if not exists public.post_reads (
  post_id bigint not null references public.posts (id) on delete cascade,
  num int not null references public.players (num) on delete cascade on update cascade,
  at timestamptz not null default now(),
  primary key (post_id, num)
);
alter table public.posts enable row level security;
alter table public.post_reads enable row level security;
revoke all on public.posts, public.post_reads from anon, authenticated;
revoke all on sequence public.posts_id_seq from anon, authenticated;

alter table public.notices drop constraint if exists notices_kind_check;
alter table public.notices add constraint notices_kind_check check (kind in ('feedback', 'reply', 'tier', 'plan', 'post'));

-- 공지 줄이 는 것 말고는 20270101100000_mail.sql 과 같다. 제목은 지금 글에서 읽어 고치면 따라간다.
create or replace function private.notice_rows(p_num int) returns table (id bigint, kind text, ref bigint, at timestamptz, read_at timestamptz, mailed_at timestamptz, title text, url text)
language sql stable security definer set search_path = '' as $$
  select n.id, n.kind, n.ref, n.at, n.read_at, n.mailed_at,
    case n.kind when 'feedback' then private.day_label(m.date) || ' 경기에 피드백 ' || f.c || '개'
                when 'reply' then private.day_label(m.date) || ' 경기 피드백에 댓글 ' || r.c || '개'
                when 'post' then '공지: ' || o.title else n.title end,
    case n.kind when 'feedback' then '/matches/scenes/?id=' || m.id || '&s=' || f.s
                when 'reply' then '/matches/scenes/?id=' || m.id || '&s=' || n.ref
                when 'post' then '/posts/?id=' || o.id
                when 'tier' then '/squad/' || n.num || '/' else '/' end
  from public.notices n
  left join lateral (select count(*) c, min(s.id) s from public.scenes s join public.scene_tags t on t.scene_id = s.id and t.num = n.num where n.kind = 'feedback' and s.id = any (n.refs)) f on true
  left join lateral (select count(*) c from public.scene_replies q where n.kind = 'reply' and q.id = any (n.refs) and not q.gone) r on true
  left join public.matches m on m.id = case n.kind when 'feedback' then n.ref when 'reply' then (select s.match_id from public.scenes s where s.id = n.ref) end
  left join public.posts o on n.kind = 'post' and o.id = n.ref
  where n.num = p_num and (n.kind = 'plan' or (n.kind = 'tier' and n.title <> '') or f.c > 0 or r.c > 0 or o.id is not null)
$$;

-- 최근 공지부터. fresh = 내가 아직 열지 않은 한 달 안의 글(나중에 들어온 사람에게 옛 글이 모두 NEW 로 뜨지 않게).
create or replace function public.posts() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when not private.is_member() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'title', x.title, 'body', x.body,
      'date', to_char(x.created_at at time zone 'Asia/Seoul', 'YYYY-MM-DD'), 'edited', x.updated_at is not null,
      'recent', x.created_at > now() - interval '30 days',
      'fresh', private.my_num() is not null and x.created_at > now() - interval '30 days'
        and not exists (select 1 from public.post_reads d where d.post_id = x.id and d.num = private.my_num())) order by x.id desc)
    from (select * from public.posts order by id desc limit 100) x), '[]'::jsonb) end
$$;

-- p_id 가 없으면 새 글. 고칠 때는 다시 알리지 않는다.
create or replace function public.save_post(p_id bigint, p_title text, p_body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare t text := btrim(coalesce(p_title, '')); b text := btrim(coalesce(p_body, ''), E' \n\r\t'); i bigint;
begin
  perform private.require_admin();
  if t = '' or b = '' then raise exception '제목과 내용을 입력해 주세요'; end if;
  if length(t) > 60 then raise exception '제목은 60자까지 쓸 수 있습니다'; end if;
  if length(b) > 3000 then raise exception '내용은 3000자까지 쓸 수 있습니다'; end if;
  if p_id is not null then
    update public.posts set title = t, body = b, updated_at = now() where id = p_id returning id into i;
    if i is null then raise exception '그 공지가 없습니다'; end if;
  else
    insert into public.posts (title, body) values (t, b) returning id into i;
    if private.my_num() is not null then insert into public.post_reads (post_id, num) values (i, private.my_num()); end if;
    insert into public.notices (num, kind, ref)
      select m.num, 'post', i from public.members m where m.num is not null and m.num is distinct from private.my_num();
  end if;
  return jsonb_build_object('id', i);
end $$;

create or replace function public.delete_post(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.posts where id = p_id;
  if not found then raise exception '그 공지가 없습니다'; end if;
  delete from public.notices where kind = 'post' and ref = p_id;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.read_post(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me int := private.my_num();
begin
  if me is not null and exists (select 1 from public.posts where id = p_id) then
    insert into public.post_reads (post_id, num) values (p_id, me) on conflict do nothing;
    update public.notices set read_at = now() where num = me and kind = 'post' and ref = p_id and read_at is null;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- 나를 지정한 피드백 전부. 안 읽은 것 먼저, 그다음 최근 경기부터. 내가 쓴 것은 뺀다(my_feedback 과 같은 기준).
create or replace function public.my_feedback_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  with x as (
    select s.id, s.match_id, m.date, s.start_s, s.body, coalesce(p.name, '') as by,
      not exists (select 1 from public.scene_reads d where d.scene_id = s.id and d.num = t.num) as fresh
    from public.scene_tags t join public.scenes s on s.id = t.scene_id join public.matches m on m.id = s.match_id
      left join public.players p on p.num = s.author
    where t.num = private.my_num() and s.author is distinct from t.num)
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'match', x.match_id, 'date', x.date, 'start', x.start_s, 'body', x.body, 'by', x.by, 'fresh', x.fresh)
    order by x.fresh desc, x.date desc, x.match_id desc, x.start_s nulls last, x.id), '[]'::jsonb) from x
$$;

revoke execute on function private.notice_rows(int) from public, anon, authenticated;
revoke execute on function public.posts(), public.save_post(bigint, text, text), public.delete_post(bigint), public.read_post(bigint), public.my_feedback_list() from public;
grant execute on function public.posts(), public.save_post(bigint, text, text), public.delete_post(bigint), public.read_post(bigint), public.my_feedback_list() to anon, authenticated;
notify pgrst, 'reload schema';
