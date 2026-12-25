-- Username, full name and optional telephone for each person.
-- Safe to run while the previous version of the site is live: accounts created
-- without these details still work and can add them in Settings.

create table public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,30}$'),
  full_name text not null check (char_length(full_name) between 1 and 100),
  telephone text check (telephone ~ '^\+?[0-9 ()-]{7,20}$'),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
create policy "own profile" on public.profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.profiles from anon, authenticated;
grant select, insert, update on public.profiles to authenticated;

-- Lets the sign-up form say "taken" before an account exists. Answers yes or no, nothing more.
create function public.username_available(wanted text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(trim(wanted)) ~ '^[a-z0-9_]{3,30}$'
    and not exists (select 1 from public.profiles p where p.username = lower(trim(wanted)));
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;

-- Same as before, plus the profile. A taken or invalid username stops the sign-up.
create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
  details jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.workspaces (name) values ('My budget') returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, new.id, 'owner');
  insert into public.categories (workspace_id, name, bucket) values
    (ws, 'Groceries', 'needs'), (ws, 'Transport', 'needs'), (ws, 'Bills and internet', 'needs'),
    (ws, 'Health', 'needs'), (ws, 'Shopping', 'wants'), (ws, 'Beauty', 'wants'),
    (ws, 'Eating out', 'wants'), (ws, 'Emergency fund', 'savings');

  if details ->> 'username' is not null then
    insert into public.profiles (user_id, username, full_name, telephone) values (
      new.id, lower(trim(details ->> 'username')), trim(details ->> 'full_name'),
      nullif(trim(details ->> 'telephone'), '')
    );
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
