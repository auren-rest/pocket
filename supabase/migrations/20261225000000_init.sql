-- Multi-tenant budget schema. Every row belongs to a workspace; row level
-- security lets a signed-in user reach only the workspaces they belong to.

create schema if not exists private;

create type public.budget_bucket as enum ('needs', 'wants', 'savings');
create type public.transaction_type as enum ('income', 'expense');
create type public.member_role as enum ('owner', 'member');

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  currency text not null default 'LKR' check (currency ~ '^[A-Z]{3}$'),
  timezone text not null default 'Asia/Colombo',
  needs_pct smallint not null default 50 check (needs_pct between 0 and 100),
  wants_pct smallint not null default 30 check (wants_pct between 0 and 100),
  savings_pct smallint not null default 20 check (savings_pct between 0 and 100),
  created_at timestamptz not null default now(),
  check (needs_pct + wants_pct + savings_pct = 100)
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on public.workspace_members (user_id);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  bucket public.budget_bucket not null,
  monthly_limit_cents bigint check (monthly_limit_cents > 0),
  created_at timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index categories_name_key on public.categories (workspace_id, lower(name));

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  type public.transaction_type not null,
  date date not null,
  description text not null check (char_length(description) between 1 and 200),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 1000000000000),
  bucket public.budget_bucket,
  category_id uuid,
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  check (type = 'expense' or (bucket is null and category_id is null)),
  -- The pair stops a transaction from pointing at another workspace's category.
  foreign key (category_id, workspace_id) references public.categories (id, workspace_id)
    on delete set null (category_id)
);
create index on public.transactions (workspace_id, date desc);
create index on public.transactions (category_id);

create table public.planned_expenses (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 1000000000000),
  saved_cents bigint not null default 0 check (saved_cents >= 0),
  due_date date not null,
  bucket public.budget_bucket not null default 'needs',
  repeat_months smallint check (repeat_months between 1 and 60),
  created_at timestamptz not null default now()
);
create index on public.planned_expenses (workspace_id, due_date);

-- Runs as its owner so the policies below do not recurse into workspace_members.
create function private.is_member(target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m
    where m.workspace_id = target and m.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.is_member(uuid) to authenticated;

alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.planned_expenses enable row level security;

create policy "members read" on public.workspaces for select to authenticated
  using (private.is_member(id));
create policy "members update" on public.workspaces for update to authenticated
  using (private.is_member(id)) with check (private.is_member(id));
create policy "read own membership" on public.workspace_members for select to authenticated
  using (user_id = (select auth.uid()));
create policy "members manage" on public.categories for all to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));
create policy "members manage" on public.transactions for all to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));
create policy "members manage" on public.planned_expenses for all to authenticated
  using (private.is_member(workspace_id)) with check (private.is_member(workspace_id));

-- Explicit grants: nothing for anon, and nobody can add themselves to a workspace.
revoke all on public.workspaces, public.workspace_members, public.categories,
  public.transactions, public.planned_expenses from anon, authenticated;
grant select on public.workspaces, public.workspace_members to authenticated;
grant update (name, currency, timezone, needs_pct, wants_pct, savings_pct)
  on public.workspaces to authenticated;
grant select, insert, update, delete
  on public.categories, public.transactions, public.planned_expenses to authenticated;

-- Each new account starts with its own workspace and a few categories.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  ws uuid;
begin
  insert into public.workspaces (name) values ('My budget') returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, new.id, 'owner');
  insert into public.categories (workspace_id, name, bucket) values
    (ws, 'Groceries', 'needs'), (ws, 'Transport', 'needs'), (ws, 'Bills and internet', 'needs'),
    (ws, 'Health', 'needs'), (ws, 'Shopping', 'wants'), (ws, 'Beauty', 'wants'),
    (ws, 'Eating out', 'wants'), (ws, 'Emergency fund', 'savings');
  return new;
end;
$$;
revoke all on function private.handle_new_user() from public;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Records a planned bill as paid in one step. Runs as the caller, so RLS applies.
create function public.pay_planned_expense(planned_id uuid, paid_on date, paid_cents bigint)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  p public.planned_expenses;
begin
  select * into p from public.planned_expenses where id = planned_id for update;
  if not found then return false; end if;

  insert into public.transactions (workspace_id, type, date, description, amount_cents, bucket)
  values (p.workspace_id, 'expense', paid_on, p.name, paid_cents, p.bucket);

  if p.repeat_months is null then
    delete from public.planned_expenses where id = p.id;
  else
    update public.planned_expenses
    set due_date = (p.due_date + make_interval(months => p.repeat_months))::date, saved_cents = 0
    where id = p.id;
  end if;
  return true;
end;
$$;
revoke all on function public.pay_planned_expense(uuid, date, bigint) from public, anon;
grant execute on function public.pay_planned_expense(uuid, date, bigint) to authenticated;
