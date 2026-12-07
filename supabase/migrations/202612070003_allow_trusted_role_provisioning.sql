-- Permit trusted server-side account provisioning while preventing users
-- from changing their own role through the public Data API.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and current_user not in ('postgres', 'service_role')
     and coalesce(private.current_user_role()::text, '') <> 'admin' then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;
