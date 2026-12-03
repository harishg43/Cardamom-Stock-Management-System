-- Let an Admin read stock rows belonging to that Admin's registered customers.
-- This restores visibility only; it does not change or delete stock records.

begin;

do $$
begin
  if to_regclass('public.stocks') is null
     or to_regclass('public.profiles') is null then
    raise exception 'public.stocks and public.profiles must exist before applying this migration.';
  end if;
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'stocks'
      and column_name = 'owner_id'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'stocks'
      and column_name = 'user_id'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'stocks'
      and column_name = 'admin_id'
  ) or not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'created_by'
  ) then
    raise exception 'Stock ownership or profile assignment columns are missing; apply the RBAC and customer stock isolation migrations first.';
  end if;
end;
$$;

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
