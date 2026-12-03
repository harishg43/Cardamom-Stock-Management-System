-- Customer-specific round sequencing and stock-to-round associations.
-- Existing rows are preserved; only unambiguous customer matches are backfilled.

begin;

do $$
begin
  if to_regclass('public.stock_rounds') is null then
    raise exception 'public.stock_rounds is missing; apply the existing RBAC migration first.';
  end if;
  if to_regclass('public.stocks') is null then
    raise exception 'public.stocks is missing; apply the existing stock schema first.';
  end if;
  if to_regclass('public.profiles') is null then
    raise exception 'public.profiles is missing; apply the existing RBAC migration first.';
  end if;
end;
$$;

alter table public.stock_rounds
  add column if not exists customer_id uuid,
  add column if not exists round_no bigint;

alter table public.stocks
  add column if not exists round_id bigint;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.stock_rounds'::regclass
      and conname = 'stock_rounds_customer_id_fkey'
  ) then
    alter table public.stock_rounds
      add constraint stock_rounds_customer_id_fkey
      foreign key (customer_id) references public.profiles(id) on delete set null;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.stocks'::regclass
      and conname = 'stocks_round_id_fkey'
  ) then
    alter table public.stocks
      add constraint stocks_round_id_fkey
      foreign key (round_id) references public.stock_rounds(id) on delete set null;
  end if;
end;
$$;

with unique_phone_matches as (
  select
    r.id as round_id,
    min(p.id::text)::uuid as customer_id
  from public.stock_rounds r
  cross join public.profiles p
  cross join lateral (
    select regexp_replace(coalesce(r.customer_phone, ''), '\D', '', 'g') as digits
  ) round_phone
  cross join lateral (
    select regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') as digits
  ) profile_phone
  where r.customer_id is null
    and upper(coalesce(p.role, '')) = 'USER'
    and nullif(round_phone.digits, '') is not null
    and nullif(
      case
        when length(round_phone.digits) = 12 and left(round_phone.digits, 2) = '91'
          then right(round_phone.digits, 10)
        when length(round_phone.digits) = 11 and left(round_phone.digits, 1) = '0'
          then right(round_phone.digits, 10)
        else round_phone.digits
      end,
      ''
    ) = nullif(
      case
        when length(profile_phone.digits) = 12 and left(profile_phone.digits, 2) = '91'
          then right(profile_phone.digits, 10)
        when length(profile_phone.digits) = 11 and left(profile_phone.digits, 1) = '0'
          then right(profile_phone.digits, 10)
        else profile_phone.digits
      end,
      ''
    )
  group by r.id
  having count(distinct p.id) = 1
)
update public.stock_rounds r
set customer_id = matches.customer_id
from unique_phone_matches matches
where r.id = matches.round_id;

-- Remove global unique indexes that constrain the open status or round number
-- without a customer key. Other unique indexes and all data remain untouched.
do $$
declare
  index_row record;
begin
  for index_row in
    select
      index_schema.nspname as schema_name,
      index_class.relname as index_name,
      constraint_row.conname as constraint_name
    from pg_index index_info
    join pg_class table_class on table_class.oid = index_info.indrelid
    join pg_namespace table_schema on table_schema.oid = table_class.relnamespace
    join pg_class index_class on index_class.oid = index_info.indexrelid
    join pg_namespace index_schema on index_schema.oid = index_class.relnamespace
    left join pg_constraint constraint_row on constraint_row.conindid = index_info.indexrelid
    where table_schema.nspname = 'public'
      and table_class.relname = 'stock_rounds'
      and index_info.indisunique
      and not exists (
        select 1
        from unnest(index_info.indkey) with ordinality as key_column(attnum, key_position)
        join pg_attribute key_attribute
          on key_attribute.attrelid = index_info.indrelid
         and key_attribute.attnum = key_column.attnum
        where key_column.key_position <= index_info.indnkeyatts
          and key_attribute.attname = 'customer_id'
      )
      and (
        exists (
          select 1
          from unnest(index_info.indkey) with ordinality as key_column(attnum, key_position)
          join pg_attribute key_attribute
            on key_attribute.attrelid = index_info.indrelid
           and key_attribute.attnum = key_column.attnum
          where key_column.key_position <= index_info.indnkeyatts
            and key_attribute.attname = 'round_no'
        )
        or (
          exists (
            select 1
            from unnest(index_info.indkey) with ordinality as key_column(attnum, key_position)
            join pg_attribute key_attribute
              on key_attribute.attrelid = index_info.indrelid
             and key_attribute.attnum = key_column.attnum
            where key_column.key_position <= index_info.indnkeyatts
              and key_attribute.attname = 'status'
          )
          and (
            index_info.indpred is null
            or pg_get_indexdef(index_info.indexrelid) ilike '%open%'
          )
        )
        or (
          index_info.indexprs is not null
          and pg_get_expr(index_info.indexprs, index_info.indrelid) ilike '%status%'
          and pg_get_expr(index_info.indexprs, index_info.indrelid) ilike '%open%'
        )
      )
  loop
    if index_row.constraint_name is not null then
      execute format(
        'alter table public.stock_rounds drop constraint %I',
        index_row.constraint_name
      );
    else
      execute format(
        'drop index %I.%I',
        index_row.schema_name,
        index_row.index_name
      );
    end if;
  end loop;
end;
$$;

do $$
begin
  if exists (
    select 1
    from public.stock_rounds
    where customer_id is not null
      and round_no is not null
    group by customer_id, round_no
    having count(*) > 1
  ) then
    raise exception
      'Duplicate round numbers exist for a customer; resolve those historical conflicts before applying this migration.';
  end if;

  if exists (
    select 1
    from public.stock_rounds
    where customer_id is not null
      and status = 'open'
    group by customer_id
    having count(*) > 1
  ) then
    raise exception
      'A customer has multiple active rounds; resolve those historical conflicts before applying this migration.';
  end if;

  if exists (
    select 1
    from public.stock_rounds
    where status = 'open'
      and customer_id is null
  ) then
    raise exception
      'An active historical round could not be matched by registered mobile number; map it to a customer before applying this migration.';
  end if;
end;
$$;

create unique index if not exists stock_rounds_customer_round_no_unique
  on public.stock_rounds(customer_id, round_no)
  where customer_id is not null and round_no is not null;

create unique index if not exists stock_rounds_one_open_per_customer
  on public.stock_rounds(customer_id)
  where customer_id is not null and status = 'open';

create index if not exists stock_rounds_customer_start_idx
  on public.stock_rounds(customer_id, start_date);

create index if not exists stocks_round_id_idx
  on public.stocks(round_id);

create or replace function public.enforce_round_ownership()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  customer_profile public.profiles%rowtype;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is null or not public.is_admin() then
      raise exception 'Only an Admin or Super Admin can start a customer round.';
    end if;

    if new.start_date is null or new.status is distinct from 'open' then
      raise exception 'A new customer round must have a start date and open status.';
    end if;

    if new.customer_id is null then
      raise exception 'A registered customer must be selected for every round.';
    end if;

    if new.round_no is null or new.round_no < 1 then
      raise exception 'A customer round must have a positive round number.';
    end if;

    select p.*
      into customer_profile
    from public.profiles p
    where p.id = new.customer_id
      and upper(coalesce(p.role, '')) = 'USER';

    if not found then
      raise exception 'The selected customer profile does not exist.';
    end if;

    if not public.is_super_admin()
       and customer_profile.created_by is distinct from auth.uid() then
      raise exception 'Forbidden: customer is not managed by this Admin.';
    end if;

    new.customer_name := customer_profile.name;
    new.customer_phone := customer_profile.phone;
    new.created_by := auth.uid();
    new.owner_id := auth.uid();
    if not public.is_super_admin() then
      new.admin_id := auth.uid();
    end if;
  elsif tg_op = 'UPDATE' then
    if new.customer_id is distinct from old.customer_id then
      raise exception 'A round cannot be reassigned to a different customer.';
    end if;

    if new.status is null or new.status not in ('open', 'finished') then
      raise exception 'Round status must be open or finished.';
    end if;

    if new.status = 'finished'
       and (new.end_date is null or new.start_date is null or new.end_date < new.start_date) then
      raise exception 'A finished round requires an end date on or after its start date.';
    end if;

    if not public.is_super_admin() then
      new.owner_id := old.owner_id;
      new.admin_id := old.admin_id;
      new.created_by := old.created_by;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists enforce_round_ownership on public.stock_rounds;
create trigger enforce_round_ownership
before insert or update on public.stock_rounds
for each row execute function public.enforce_round_ownership();

create or replace function public.start_customer_round(
  p_customer_id uuid,
  p_start_date date
)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  customer_profile public.profiles%rowtype;
  next_round_no bigint;
  inserted_round_id bigint;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Only an Admin or Super Admin can start a customer round.';
  end if;

  if p_start_date is null then
    raise exception 'A start date is required for a customer round.';
  end if;

  select p.*
    into customer_profile
  from public.profiles p
  where p.id = p_customer_id
    and upper(coalesce(p.role, '')) = 'USER';

  if not found then
    raise exception 'The selected customer profile does not exist.';
  end if;

  if not public.is_super_admin()
     and customer_profile.created_by is distinct from auth.uid() then
    raise exception 'Forbidden: customer is not managed by this Admin.';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_customer_id::text, 0));

  if exists (
    select 1
    from public.stock_rounds r
    where r.customer_id = p_customer_id
      and r.status = 'open'
  ) then
    raise exception using
      errcode = '23505',
      message = 'An active round already exists for this customer.';
  end if;

  select greatest(coalesce(max(r.round_no), 0), count(*)) + 1
    into next_round_no
  from public.stock_rounds r
  where r.customer_id = p_customer_id;

  insert into public.stock_rounds (
    customer_id,
    customer_name,
    customer_phone,
    round_no,
    start_date,
    status,
    created_by,
    owner_id,
    admin_id
  )
  values (
    p_customer_id,
    customer_profile.name,
    customer_profile.phone,
    next_round_no,
    p_start_date,
    'open',
    auth.uid(),
    auth.uid(),
    case when public.is_super_admin() then null else auth.uid() end
  )
  returning id into inserted_round_id;

  return inserted_round_id;
end;
$$;

revoke all on function public.start_customer_round(uuid, date) from public;
revoke all on function public.start_customer_round(uuid, date) from anon;
grant execute on function public.start_customer_round(uuid, date) to authenticated;

create or replace function public.assign_stock_round()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  round_customer_id uuid;
begin
  if tg_op = 'UPDATE'
     and (
       new.owner_id is distinct from old.owner_id
       or new.stock_date is distinct from old.stock_date
     ) then
    new.round_id := null;
  end if;

  if new.round_id is not null then
    select r.customer_id
      into round_customer_id
    from public.stock_rounds r
    where r.id = new.round_id;

    if round_customer_id is distinct from new.owner_id then
      raise exception 'A stock transaction and its round must belong to the same customer.';
    end if;
  elsif new.owner_id is not null then
    select customer_period.id
      into new.round_id
    from (
      select
        r.id,
        r.start_date,
        r.status,
        r.end_date,
        lead(r.start_date) over (
          partition by r.customer_id
          order by r.start_date, r.round_no nulls last, r.id
        ) as next_start_date
      from public.stock_rounds r
      where r.customer_id = new.owner_id
        and r.start_date is not null
    ) customer_period
    where new.stock_date >= customer_period.start_date
      and new.stock_date <= coalesce(
        case
          when customer_period.status = 'finished' then customer_period.end_date
        end,
        customer_period.next_start_date - 1,
        case when customer_period.status = 'open' then 'infinity'::date end
      )
    order by customer_period.start_date desc, customer_period.id desc
    limit 1;
  end if;

  return new;
end;
$$;

drop trigger if exists zz_assign_stock_round on public.stocks;
create trigger zz_assign_stock_round
before insert or update on public.stocks
for each row execute function public.assign_stock_round();

-- Normalize legacy stock ownership only when an existing user ID or a unique
-- registered mobile number identifies the customer. Creator/admin ownership is
-- left unchanged, preserving role-scoped access.
alter table public.stocks disable trigger enforce_stock_ownership;

with unique_stock_phone_matches as (
  select
    s.id as stock_id,
    min(p.id::text)::uuid as customer_id
  from public.stocks s
  cross join public.profiles p
  cross join lateral (
    select regexp_replace(coalesce(s.customer_phone, ''), '\D', '', 'g') as digits
  ) stock_phone
  cross join lateral (
    select regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') as digits
  ) profile_phone
  where upper(coalesce(p.role, '')) = 'USER'
    and nullif(stock_phone.digits, '') is not null
    and nullif(
      case
        when length(stock_phone.digits) = 12 and left(stock_phone.digits, 2) = '91'
          then right(stock_phone.digits, 10)
        when length(stock_phone.digits) = 11 and left(stock_phone.digits, 1) = '0'
          then right(stock_phone.digits, 10)
        else stock_phone.digits
      end,
      ''
    ) = nullif(
      case
        when length(profile_phone.digits) = 12 and left(profile_phone.digits, 2) = '91'
          then right(profile_phone.digits, 10)
        when length(profile_phone.digits) = 11 and left(profile_phone.digits, 1) = '0'
          then right(profile_phone.digits, 10)
        else profile_phone.digits
      end,
      ''
    )
  group by s.id
  having count(distinct p.id) = 1
),
stock_customer_matches as (
  select
    s.id as stock_id,
    coalesce(user_profile.id, phone_match.customer_id) as customer_id
  from public.stocks s
  left join public.profiles owner_profile
    on owner_profile.id = s.owner_id
   and upper(coalesce(owner_profile.role, '')) = 'USER'
  left join public.profiles user_profile
    on user_profile.id = s.user_id
   and upper(coalesce(user_profile.role, '')) = 'USER'
  left join unique_stock_phone_matches phone_match
    on phone_match.stock_id = s.id
  where owner_profile.id is null
)
update public.stocks s
set
  owner_id = matches.customer_id,
  user_id = matches.customer_id
from stock_customer_matches matches
where s.id = matches.stock_id
  and matches.customer_id is not null;

alter table public.stocks enable trigger enforce_stock_ownership;

with round_periods as (
  select
    r.id,
    r.customer_id,
    r.start_date,
    r.end_date,
    r.status,
    lead(r.start_date) over (
      partition by r.customer_id
      order by r.start_date, r.round_no nulls last, r.id
    ) as next_start_date
  from public.stock_rounds r
  where r.customer_id is not null
    and r.start_date is not null
),
period_matches as (
  select
    s.id as stock_id,
    p.id as round_id,
    row_number() over (
      partition by s.id
      order by p.start_date desc, p.id desc
    ) as match_order
  from public.stocks s
  join round_periods p
    on p.customer_id = s.owner_id
   and s.stock_date >= p.start_date
   and s.stock_date <= coalesce(
     case
       when p.status = 'finished' then p.end_date
     end,
     p.next_start_date - 1,
     case when p.status = 'open' then 'infinity'::date end
   )
  where s.round_id is null
)
update public.stocks s
set round_id = matches.round_id
from period_matches matches
where s.id = matches.stock_id
  and matches.match_order = 1;

drop policy if exists rounds_read_isolated on public.stock_rounds;
create policy rounds_read_isolated on public.stock_rounds
for select to authenticated using (
  public.is_super_admin()
  or (
    public.is_admin()
    and (
      admin_id = auth.uid()
      or created_by = auth.uid()
      or owner_id = auth.uid()
    )
  )
  or (
    public.current_profile_role() = 'USER'
    and (
      customer_id = auth.uid()
      or owner_id = auth.uid()
      or created_by = auth.uid()
    )
  )
);

commit;
