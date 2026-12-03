-- Persist movement type explicitly. Existing stock values are not changed.
-- Legacy Stock Out rows are recognized by the previously required reason or
-- a negative after-dry weight; all other historical transactions are Stock In.

begin;

alter table public.stocks
  add column if not exists movement_type text;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'stocks'
      and column_name = 'stock_reason'
  ) then
    execute $migration$
      update public.stocks
      set movement_type = case
        when nullif(btrim(coalesce(stock_reason, '')), '') is not null
          or coalesce(after_dry_weight, 0) < 0
          then 'out'
        else 'in'
      end
      where movement_type is null
    $migration$;
  else
    update public.stocks
    set movement_type = case
      when coalesce(after_dry_weight, 0) < 0 then 'out'
      else 'in'
    end
    where movement_type is null;
  end if;
end;
$$;

alter table public.stocks
  alter column movement_type set default 'in',
  alter column movement_type set not null;

alter table public.stocks
  drop constraint if exists stocks_movement_type_valid;

alter table public.stocks
  add constraint stocks_movement_type_valid
  check (movement_type in ('in', 'out'));

commit;
