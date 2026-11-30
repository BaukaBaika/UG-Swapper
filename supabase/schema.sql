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
