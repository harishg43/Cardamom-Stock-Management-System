-- Prefer the explicitly selected customer profile when assigning stock ownership.
-- Phone lookup remains as a compatibility fallback for existing clients.
create or replace function public.enforce_stock_ownership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  selected_customer_id uuid;
begin
  if tg_op = 'INSERT' then
    new.created_by = auth.uid();

    select p.id into selected_customer_id
    from public.profiles p
    where p.id = new.owner_id
      and p.role = 'USER'
    limit 1;

    if selected_customer_id is null then
      select p.id into selected_customer_id
      from public.profiles p
      where p.phone = new.customer_phone
        and p.role = 'USER'
      limit 1;
    end if;

    new.user_id = coalesce(selected_customer_id, auth.uid());
    new.owner_id = new.user_id;

    if not public.is_super_admin() then
      new.admin_id = auth.uid();
      if selected_customer_id is not null and exists (
        select 1
        from public.profiles p
        where p.id = selected_customer_id
          and p.role = 'USER'
          and p.created_by is distinct from auth.uid()
      ) then
        raise exception 'Forbidden: customer is not managed by this admin';
      end if;
    end if;
  elsif tg_op = 'UPDATE' then
    if not public.is_super_admin() then
      new.owner_id = old.owner_id;
      new.admin_id = old.admin_id;
      new.created_by = old.created_by;
      new.user_id = old.user_id;
    end if;
  end if;

  return new;
end;
$$;
