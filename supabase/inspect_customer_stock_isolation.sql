-- Read-only inspection for Gurusamy/Surlisamy and the 2026-11-24 transaction.

select id as customer_id, name, phone, role, created_by
from public.profiles
where upper(coalesce(role, '')) = 'USER'
  and lower(trim(name)) in ('gurusamy', 'surlisamy')
order by lower(trim(name)), id;

with target_profiles as (
  select
    id,
    name,
    regexp_replace(coalesce(phone, ''), '\D', '', 'g') as phone_digits
  from public.profiles
  where upper(coalesce(role, '')) = 'USER'
    and lower(trim(name)) in ('gurusamy', 'surlisamy')
)
select
  s.id as transaction_id,
  s.stock_date,
  s.customer_name as stored_customer_name,
  s.customer_phone as stored_customer_phone,
  s.owner_id,
  owner_profile.name as owner_profile_name,
  s.user_id,
  user_profile.name as user_profile_name,
  coalesce(s.owner_id, s.user_id) as canonical_customer_id
from public.stocks s
left join public.profiles owner_profile on owner_profile.id = s.owner_id
left join public.profiles user_profile on user_profile.id = s.user_id
where s.stock_date::date = date '2026-11-24'
  and (
    lower(trim(s.customer_name)) in ('gurusamy', 'surlisamy')
    or regexp_replace(coalesce(s.customer_phone, ''), '\D', '', 'g') in (
      select phone_digits from target_profiles where phone_digits <> ''
    )
    or s.owner_id in (select id from target_profiles)
    or s.user_id in (select id from target_profiles)
  )
order by s.stock_date, s.id;
