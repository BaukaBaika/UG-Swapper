-- =====================================================================
--  UG Swapper — database schema for Supabase (PostgreSQL)
--  Run this whole file once in: Supabase dashboard → SQL Editor → New query
--
--  Who can see what (enforced by Row Level Security, not by the website):
--   • only university e-mail addresses can create an account
--   • every signed-in student sees all open classes + names of their owners
--   • phone / e-mail of a student are visible ONLY to someone whose
--     swap request with them has been ACCEPTED
--   • requests and messages are visible only to the two students involved
--   • when both students confirm the swap, ownership of the two class
--     slots is exchanged in one transaction
-- =====================================================================

-- ---------- 1. Allowed e-mail domains ---------------------------------
-- Change this list if you use it at another university.
create or replace function public.is_allowed_email(addr text)
returns boolean language sql immutable as $$
  select addr is not null and (
       lower(addr) like '%@warwick.ac.uk'
    or lower(addr) like '%@live.warwick.ac.uk'
  );
$$;

create or replace function public.check_university_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_allowed_email(new.email) then
    raise exception 'Please sign up with your university e-mail address';
  end if;
  return new;
end $$;

drop trigger if exists check_university_email on auth.users;
create trigger check_university_email
  before insert on auth.users
  for each row execute function public.check_university_email();

-- ---------- 2. Tables -------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null check (char_length(full_name) between 2 and 80),
  course      text check (char_length(course) <= 80),
  year        smallint check (year between 1 and 6),
  created_at  timestamptz not null default now()
);

-- private contact details, readable only after an accepted request
create table if not exists public.contacts (
  user_id     uuid primary key references public.profiles(id) on delete cascade,
  email       text check (char_length(email) <= 120),
  phone       text check (char_length(phone) <= 40),
  other       text check (char_length(other) <= 120)   -- e.g. "WhatsApp" / "Telegram @name"
);

create table if not exists public.classes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  module_code  text not null check (char_length(module_code) between 2 and 20),
  module_name  text check (char_length(module_name) <= 120),
  kind         text not null default 'Seminar'
               check (kind in ('Seminar','Lecture','Workshop','Lab','Tutorial','Other')),
  day          smallint not null check (day between 0 and 6),   -- 0 = Monday
  start_time   time not null,
  end_time     time not null,
  room         text check (char_length(room) <= 60),
  wanted_days  smallint[] not null default '{}',                -- days the owner would swap to
  note         text check (char_length(note) <= 300),
  open_to_swap boolean not null default true,
  created_at   timestamptz not null default now(),
  check (end_time > start_time)
);
create index if not exists classes_user_idx   on public.classes(user_id);
create index if not exists classes_module_idx on public.classes(upper(module_code));

create table if not exists public.swap_requests (
  id              uuid primary key default gen_random_uuid(),
  from_user       uuid not null default auth.uid(),
  to_user         uuid not null,
  offer_class     uuid not null,
  want_class      uuid not null,
  note            text check (char_length(note) <= 500),
  status          text not null default 'pending'
                  check (status in ('pending','accepted','declined','cancelled','completed')),
  from_confirmed  boolean not null default false,
  to_confirmed    boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint sr_from_fk foreign key (from_user) references public.profiles(id) on delete cascade,
  constraint sr_to_fk   foreign key (to_user)   references public.profiles(id) on delete cascade,
  constraint sr_offer_fk foreign key (offer_class) references public.classes(id) on delete cascade,
  constraint sr_want_fk  foreign key (want_class)  references public.classes(id) on delete cascade,
  check (from_user <> to_user)
);
create unique index if not exists one_open_request
  on public.swap_requests(from_user, offer_class, want_class)
  where status in ('pending','accepted');

create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  request_id  uuid not null references public.swap_requests(id) on delete cascade,
  sender      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 1000),
  created_at  timestamptz not null default now()
);
create index if not exists messages_req_idx on public.messages(request_id, created_at);

-- ---------- 3. Row Level Security ------------------------------------
alter table public.profiles      enable row level security;
alter table public.contacts      enable row level security;
alter table public.classes       enable row level security;
alter table public.swap_requests enable row level security;
alter table public.messages      enable row level security;

-- profiles: everyone signed in reads names; you write only yours
drop policy if exists profiles_read  on public.profiles;
drop policy if exists profiles_write on public.profiles;
drop policy if exists profiles_upd   on public.profiles;
create policy profiles_read  on public.profiles for select to authenticated using (true);
create policy profiles_write on public.profiles for insert to authenticated with check (id = auth.uid());
create policy profiles_upd   on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- contacts: yours, or the other side of an accepted / completed swap
drop policy if exists contacts_read on public.contacts;
drop policy if exists contacts_ins  on public.contacts;
drop policy if exists contacts_upd  on public.contacts;
create policy contacts_read on public.contacts for select to authenticated using (
  user_id = auth.uid() or exists (
    select 1 from public.swap_requests r
    where r.status in ('accepted','completed')
      and ((r.from_user = auth.uid() and r.to_user = contacts.user_id)
        or (r.to_user = auth.uid() and r.from_user = contacts.user_id))
  )
);
create policy contacts_ins on public.contacts for insert to authenticated with check (user_id = auth.uid());
create policy contacts_upd on public.contacts for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- classes: everyone signed in reads; you manage only yours
drop policy if exists classes_read on public.classes;
drop policy if exists classes_ins  on public.classes;
drop policy if exists classes_upd  on public.classes;
drop policy if exists classes_del  on public.classes;
create policy classes_read on public.classes for select to authenticated using (true);
create policy classes_ins  on public.classes for insert to authenticated with check (user_id = auth.uid());
create policy classes_upd  on public.classes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy classes_del  on public.classes for delete to authenticated using (user_id = auth.uid());

-- swap requests: only the two students see them; status changes go
-- through respond_request() below, so there is no UPDATE policy
drop policy if exists sr_read on public.swap_requests;
drop policy if exists sr_ins  on public.swap_requests;
create policy sr_read on public.swap_requests for select to authenticated
  using (auth.uid() in (from_user, to_user));
create policy sr_ins on public.swap_requests for insert to authenticated with check (
  from_user = auth.uid()
  and status = 'pending' and not from_confirmed and not to_confirmed
  and exists (select 1 from public.classes c where c.id = offer_class and c.user_id = auth.uid())
  and exists (select 1 from public.classes c where c.id = want_class  and c.user_id = to_user and c.open_to_swap)
);

-- messages: only the two students of a live request
drop policy if exists msg_read on public.messages;
drop policy if exists msg_ins  on public.messages;
create policy msg_read on public.messages for select to authenticated using (
  exists (select 1 from public.swap_requests r
          where r.id = request_id and auth.uid() in (r.from_user, r.to_user))
);
create policy msg_ins on public.messages for insert to authenticated with check (
  sender = auth.uid() and exists (
    select 1 from public.swap_requests r
    where r.id = request_id and auth.uid() in (r.from_user, r.to_user)
      and r.status in ('pending','accepted')
  )
);

-- ---------- 4. Request actions ---------------------------------------
-- action: 'accept' | 'decline' | 'cancel' | 'confirm'
create or replace function public.respond_request(req uuid, action text)
returns text language plpgsql security definer set search_path = public as $$
declare
  r  public.swap_requests;
  me uuid := auth.uid();
begin
  select * into r from public.swap_requests where id = req for update;
  if not found or me is null or me not in (r.from_user, r.to_user) then
    raise exception 'Request not found';
  end if;

  if action = 'accept' then
    if me <> r.to_user or r.status <> 'pending' then raise exception 'You cannot accept this request'; end if;
    update public.swap_requests set status = 'accepted', updated_at = now() where id = req;
    return 'accepted';

  elsif action = 'decline' then
    if me <> r.to_user or r.status <> 'pending' then raise exception 'You cannot decline this request'; end if;
    update public.swap_requests set status = 'declined', updated_at = now() where id = req;
    return 'declined';

  elsif action = 'cancel' then
    if r.status = 'accepted' or (r.status = 'pending' and me = r.from_user) then
      update public.swap_requests set status = 'cancelled', updated_at = now() where id = req;
      return 'cancelled';
    end if;
    raise exception 'You cannot cancel this request';

  elsif action = 'confirm' then
    if r.status <> 'accepted' then raise exception 'Only accepted swaps can be confirmed'; end if;
    if me = r.from_user then
      update public.swap_requests set from_confirmed = true, updated_at = now() where id = req returning * into r;
    else
      update public.swap_requests set to_confirmed = true, updated_at = now() where id = req returning * into r;
    end if;

    if r.from_confirmed and r.to_confirmed then
      -- both sides confirmed: exchange the two slots
      if not exists (select 1 from public.classes where id = r.offer_class and user_id = r.from_user)
         or not exists (select 1 from public.classes where id = r.want_class and user_id = r.to_user) then
        update public.swap_requests set status = 'cancelled', updated_at = now() where id = req;
        raise exception 'One of the classes has changed — the swap was cancelled';
      end if;
      update public.classes set user_id = r.to_user,   open_to_swap = false where id = r.offer_class;
      update public.classes set user_id = r.from_user, open_to_swap = false where id = r.want_class;
      update public.swap_requests set status = 'completed', updated_at = now() where id = req;
      -- other open requests about these two slots are no longer valid
      update public.swap_requests set status = 'cancelled', updated_at = now()
        where id <> req and status in ('pending','accepted')
          and (offer_class in (r.offer_class, r.want_class) or want_class in (r.offer_class, r.want_class));
      return 'completed';
    end if;
    return 'confirmed';
  end if;

  raise exception 'Unknown action';
end $$;

revoke all on function public.respond_request(uuid, text) from public, anon;
grant execute on function public.respond_request(uuid, text) to authenticated;

-- ---------- 5. Live updates (chat + request status) ------------------
do $$ begin
  begin alter publication supabase_realtime add table public.messages;      exception when others then null; end;
  begin alter publication supabase_realtime add table public.swap_requests; exception when others then null; end;
end $$;

-- =====================================================================
--  v2: visit counter, site stats, catalogue, forums, account deletion
--  (safe to run again; run the whole file after updating)
-- =====================================================================

-- ---------- 6. Visit counter (anonymous) ------------------------------
-- Stores only a random ID the browser generates — no IP, no e-mail, no device data.
create table if not exists public.visits (
  day      date not null,
  visitor  uuid not null,
  primary key (day, visitor)
);
alter table public.visits enable row level security;   -- no policies: only the functions below touch it

create or replace function public.track_visit(v uuid)
returns void language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'Europe/London')::date;
begin
  insert into public.visits(day, visitor) values (today, v) on conflict do nothing;
  delete from public.visits where day < today - 400;      -- keep about 13 months
end $$;

create or replace function public.site_stats()
returns json language sql stable security definer set search_path = public as $$
  with d as (select (now() at time zone 'Europe/London')::date as t)
  select json_build_object(
    'today',     (select count(*) from public.visits, d where day = d.t),
    'yesterday', (select count(*) from public.visits, d where day = d.t - 1),
    'last30',    (select count(distinct visitor) from public.visits, d where day > d.t - 30),
    'students',  (select count(*) from public.profiles),
    'open_slots',(select count(*) from public.classes where open_to_swap),
    -- pairs of open slots in the same module, owned by different students, at different times
    'possible_swaps', (select count(*) from public.classes a join public.classes b
        on upper(a.module_code) = upper(b.module_code) and a.id < b.id and a.user_id <> b.user_id
       and (a.day, a.start_time) <> (b.day, b.start_time)
       where a.open_to_swap and b.open_to_swap)
  );
$$;
revoke all on function public.track_visit(uuid), public.site_stats() from public;
grant execute on function public.track_visit(uuid), public.site_stats() to anon, authenticated;

-- ---------- 7. Catalogue: departments + modules -----------------------
-- Filled from the starter list below and, if configured, from the Tabula API
-- by the edge function supabase/functions/warwick (action "sync").
create table if not exists public.departments (
  code     text primary key,
  name     text not null,
  faculty  text,
  source   text not null default 'starter'
);
create table if not exists public.modules (
  code             text primary key,
  name             text,
  department_code  text,
  active           boolean not null default true,
  source           text not null default 'tabula',
  updated_at       timestamptz not null default now()
);
alter table public.departments enable row level security;
alter table public.modules     enable row level security;
drop policy if exists departments_read on public.departments;
drop policy if exists modules_read on public.modules;
create policy departments_read on public.departments for select to anon, authenticated using (true);
create policy modules_read     on public.modules     for select to anon, authenticated using (true);

insert into public.departments(code, name, faculty) values
 ('CX','Classics and Ancient History','Arts'),('EN','English and Comparative Literary Studies','Arts'),
 ('FI','Film and Television Studies','Arts'),('HI','History','Arts'),('HA','History of Art','Arts'),
 ('FR','Modern Languages and Cultures — French','Arts'),('GE','Modern Languages and Cultures — German','Arts'),
 ('IT','Modern Languages and Cultures — Italian','Arts'),('HP','Modern Languages and Cultures — Hispanic Studies','Arts'),
 ('PH','Philosophy','Arts'),('TH','Theatre and Performance Studies','Arts'),
 ('IB','Warwick Business School','Social Sciences'),('EC','Economics','Social Sciences'),
 ('IE','Education Studies','Social Sciences'),('LA','Law','Social Sciences'),
 ('PO','Politics and International Studies','Social Sciences'),('SO','Sociology','Social Sciences'),
 ('IM','Centre for Interdisciplinary Methodologies','Social Sciences'),
 ('CH','Chemistry','Science, Engineering and Medicine'),('CS','Computer Science','Science, Engineering and Medicine'),
 ('ES','Engineering','Science, Engineering and Medicine'),('LF','Life Sciences','Science, Engineering and Medicine'),
 ('BS','Life Sciences (BS modules)','Science, Engineering and Medicine'),('MA','Mathematics','Science, Engineering and Medicine'),
 ('PX','Physics','Science, Engineering and Medicine'),('PS','Psychology','Science, Engineering and Medicine'),
 ('ST','Statistics','Science, Engineering and Medicine'),('MD','Warwick Medical School','Science, Engineering and Medicine'),
 ('MS','Warwick Medical School (MS modules)','Science, Engineering and Medicine'),('WM','WMG','Science, Engineering and Medicine'),
 ('IL','Institute for Advanced Teaching and Learning','Cross-faculty'),('GD','Global Sustainable Development','Cross-faculty')
on conflict (code) do nothing;

-- every module known to the site: official list + anything students entered
create or replace function public.module_catalogue()
returns table(code text, name text, department_code text, open_slots bigint, students bigint, official boolean)
language sql stable security definer set search_path = public as $$
  with c as (
    select upper(module_code) as code, max(module_name) as name,
           count(*) filter (where open_to_swap) as open_slots, count(distinct user_id) as students
    from public.classes group by 1
  )
  select coalesce(upper(m.code), c.code),
         coalesce(nullif(m.name, ''), c.name),
         coalesce(m.department_code, left(coalesce(m.code, c.code), 2)),
         coalesce(c.open_slots, 0), coalesce(c.students, 0),
         m.code is not null
  from (select * from public.modules where active) m
  full join c on upper(m.code) = c.code
  order by 1
  limit 20000;
$$;
grant execute on function public.module_catalogue() to authenticated;

-- ---------- 8. Forums -------------------------------------------------
-- forum key: 'general', 'swaps', or a department code such as 'IB'
create table if not exists public.forum_threads (
  id            uuid primary key default gen_random_uuid(),
  forum         text not null check (forum ~ '^[a-z]{3,12}$|^[A-Z]{2}$'),
  title         text not null check (char_length(title) between 3 and 140),
  body          text not null check (char_length(body) between 1 and 4000),
  author        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  replies       int not null default 0,
  last_post_at  timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
create index if not exists threads_forum_idx on public.forum_threads(forum, last_post_at desc);

create table if not exists public.forum_posts (
  id          uuid primary key default gen_random_uuid(),
  thread_id   uuid not null references public.forum_threads(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 4000),
  author      uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index if not exists posts_thread_idx on public.forum_posts(thread_id, created_at);

alter table public.forum_threads enable row level security;
alter table public.forum_posts   enable row level security;
drop policy if exists ft_read on public.forum_threads;
drop policy if exists ft_ins  on public.forum_threads;
drop policy if exists ft_del  on public.forum_threads;
drop policy if exists fp_read on public.forum_posts;
drop policy if exists fp_ins  on public.forum_posts;
drop policy if exists fp_del  on public.forum_posts;
create policy ft_read on public.forum_threads for select to authenticated using (true);
create policy ft_ins  on public.forum_threads for insert to authenticated
  with check (author = auth.uid() and replies = 0);
create policy ft_del  on public.forum_threads for delete to authenticated using (author = auth.uid());
create policy fp_read on public.forum_posts for select to authenticated using (true);
create policy fp_ins  on public.forum_posts for insert to authenticated with check (author = auth.uid());
create policy fp_del  on public.forum_posts for delete to authenticated using (author = auth.uid());

create or replace function public.bump_thread()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.forum_threads set replies = replies + 1, last_post_at = now() where id = new.thread_id;
  else
    update public.forum_threads set replies = greatest(replies - 1, 0) where id = old.thread_id;
  end if;
  return null;
end $$;
drop trigger if exists bump_thread on public.forum_posts;
create trigger bump_thread after insert or delete on public.forum_posts
  for each row execute function public.bump_thread();

create or replace function public.forum_stats()
returns table(forum text, threads bigint, posts bigint, last_post_at timestamptz)
language sql stable security definer set search_path = public as $$
  select forum, count(*), count(*) + coalesce(sum(replies), 0), max(last_post_at)
  from public.forum_threads group by forum;
$$;
grant execute on function public.forum_stats() to authenticated;

-- ---------- 9. Delete my account (UK GDPR right to erasure) ----------
-- Removes the login and, through ON DELETE CASCADE, profile, contacts, classes,
-- requests, messages and forum posts.
create or replace function public.delete_me()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;

-- =====================================================================
--  v3: swaps only within the same year of study, abuse limits, privacy
-- =====================================================================

-- year 0 = Foundation, 1–4 = undergraduate years
alter table public.profiles drop constraint if exists profiles_year_check;
alter table public.profiles add constraint profiles_year_check check (year between 0 and 6);
update public.profiles set year = 1 where year is null;
alter table public.profiles alter column year set not null;

create or replace function public.year_of(u uuid)
returns smallint language sql stable security definer set search_path = public as $$
  select year from public.profiles where id = u;
$$;

-- a request is only possible between two students of the same year
drop policy if exists sr_ins on public.swap_requests;
create policy sr_ins on public.swap_requests for insert to authenticated with check (
  from_user = auth.uid()
  and status = 'pending' and not from_confirmed and not to_confirmed
  and public.year_of(auth.uid()) = public.year_of(to_user)
  and exists (select 1 from public.classes c where c.id = offer_class and c.user_id = auth.uid())
  and exists (select 1 from public.classes c where c.id = want_class  and c.user_id = to_user and c.open_to_swap)
);

-- possible swaps: same module, same year, different students, different times
create or replace function public.site_stats()
returns json language sql stable security definer set search_path = public as $$
  with d as (select (now() at time zone 'Europe/London')::date as t)
  select json_build_object(
    'today',     (select count(*) from public.visits, d where day = d.t),
    'yesterday', (select count(*) from public.visits, d where day = d.t - 1),
    'last30',    (select count(distinct visitor) from public.visits, d where day > d.t - 30),
    'students',  (select count(*) from public.profiles),
    'open_slots',(select count(*) from public.classes where open_to_swap),
    'possible_swaps', (select count(*)
       from public.classes a join public.profiles pa on pa.id = a.user_id,
            public.classes b join public.profiles pb on pb.id = b.user_id
       where a.open_to_swap and b.open_to_swap and a.id < b.id and a.user_id <> b.user_id
         and upper(a.module_code) = upper(b.module_code) and pa.year = pb.year
         and (a.day, a.start_time) <> (b.day, b.start_time))
  );
$$;

-- limits against spam and scraping-by-posting (per student)
create or replace function public.rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int; lim int;
begin
  if tg_table_name = 'swap_requests' then
    select count(*) into n from public.swap_requests where from_user = auth.uid() and created_at > now() - interval '1 day'; lim := 20;
  elsif tg_table_name = 'messages' then
    select count(*) into n from public.messages where sender = auth.uid() and created_at > now() - interval '1 hour'; lim := 60;
  elsif tg_table_name = 'forum_threads' then
    select count(*) into n from public.forum_threads where author = auth.uid() and created_at > now() - interval '1 day'; lim := 5;
  elsif tg_table_name = 'forum_posts' then
    select count(*) into n from public.forum_posts where author = auth.uid() and created_at > now() - interval '1 hour'; lim := 30;
  elsif tg_table_name = 'classes' then
    select count(*) into n from public.classes where user_id = auth.uid(); lim := 25;
  else
    return new;
  end if;
  if n >= lim then raise exception 'Limit reached — please try again later'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['swap_requests','messages','forum_threads','forum_posts','classes'] loop
    execute format('drop trigger if exists rate_limit on public.%I', t);
    execute format('create trigger rate_limit before insert on public.%I for each row execute function public.rate_limit()', t);
  end loop;
end $$;

-- after a completed swap, personal notes and wishes must not move to the other student
create or replace function public.clear_personal_on_swap()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.user_id <> old.user_id then
    new.note := null; new.wanted_days := '{}'; new.open_to_swap := false;
  end if;
  return new;
end $$;
drop trigger if exists clear_personal_on_swap on public.classes;
create trigger clear_personal_on_swap before update on public.classes
  for each row execute function public.clear_personal_on_swap();

-- chats of closed requests are deleted after 90 days (call daily, e.g. with pg_cron:
--   select cron.schedule('ugs-cleanup', '15 3 * * *', 'select public.cleanup_old_data()'); )
create or replace function public.cleanup_old_data()
returns void language sql security definer set search_path = public as $$
  delete from public.messages m using public.swap_requests r
   where m.request_id = r.id and r.status in ('declined','cancelled','completed')
     and r.updated_at < now() - interval '90 days';
  delete from public.swap_requests
   where status in ('declined','cancelled') and updated_at < now() - interval '180 days';
$$;
revoke all on function public.cleanup_old_data() from public, anon, authenticated;
