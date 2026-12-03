-- Enforce one registered customer ID as the owner of every new stock row.
-- This migration does not update or delete existing stock records.

begin;

do $$
begin
  if to_regclass('public.stocks') is null then
    raise exception 'public.stocks is missing; apply the stock and RBAC migrations first.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing; apply the RBAC migration first.';
  end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stocks' and column_name = 'owner_id'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stocks' and column_name = 'user_id'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stocks' and column_name = 'created_by'
  ) or not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'stocks' and column_name = 'admin_id'
  ) then
    raise exception 'Stock ownership columns are missing; apply the RBAC migration first.';
  end if;
end;
$$;

create or replace function public.enforce_stock_ownership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  selected_customer_id uuid;
  customer_profile public.profiles%rowtype;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or not public.is_admin() then
      raise exception 'Only an Admin or Super Admin can add customer stock.';
    end if;

    selected_customer_id := coalesce(new.owner_id, new.user_id);
    if selected_customer_id is null then
      raise exception 'A registered customer must be selected for every stock transaction.';
    end if;

    select p.*
      into customer_profile
    from public.profiles p
    where p.id = selected_customer_id
      and upper(coalesce(p.role, '')) = 'USER';

    if not found then
      raise exception 'The selected stock owner must be a registered customer, not the logged-in Admin.';
    end if;

    if not public.is_super_admin()
       and customer_profile.created_by is distinct from auth.uid() then
      raise exception 'Forbidden: customer is not managed by this Admin.';
    end if;

    new.owner_id := customer_profile.id;
    new.user_id := customer_profile.id;
    new.customer_name := customer_profile.name;
    new.customer_phone := customer_profile.phone;
    new.created_by := auth.uid();
    if not public.is_super_admin() then
      new.admin_id := auth.uid();
    end if;
  elsif tg_op = 'UPDATE' then
    if new.owner_id is distinct from old.owner_id
       or new.user_id is distinct from old.user_id then
      raise exception 'Stock ownership cannot be changed through a transaction edit.';
    end if;

    new.owner_id := old.owner_id;
    new.user_id := old.user_id;
    new.admin_id := old.admin_id;
    new.created_by := old.created_by;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_stock_ownership on public.stocks;
create trigger enforce_stock_ownership
before insert or update on public.stocks
for each row execute function public.enforce_stock_ownership();

create index if not exists stocks_customer_owner_idx
  on public.stocks ((coalesce(owner_id, user_id)));

drop policy if exists stocks_read_isolated on public.stocks;
create policy stocks_read_isolated on public.stocks
for select to authenticated using (
  public.is_super_admin()
  or (
    upper(coalesce(public.current_profile_role(), '')) = 'ADMIN'
    and (
      admin_id = auth.uid()
      or exists (
        select 1
        from public.profiles customer
        where customer.id = coalesce(stocks.owner_id, stocks.user_id)
          and upper(coalesce(customer.role, '')) = 'USER'
          and customer.created_by = auth.uid()
      )
    )
  )
  or (
    upper(coalesce(public.current_profile_role(), '')) = 'USER'
    and coalesce(owner_id, user_id) = auth.uid()
  )
);

commit;
