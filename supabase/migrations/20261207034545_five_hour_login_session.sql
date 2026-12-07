-- Validate the lifetime of the caller's own authenticated Supabase session.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.get_app_session_expiry()
returns timestamptz
language sql stable security definer set search_path = ''
as $$
  select s.created_at + interval '5 hours'
  from auth.sessions s
  where s.id = nullif(auth.jwt()->>'session_id', '')::uuid
    and s.user_id = (select auth.uid())
    and s.created_at + interval '5 hours' > statement_timestamp();
$$;

revoke execute on function private.get_app_session_expiry() from public, anon;
grant execute on function private.get_app_session_expiry() to authenticated;

create or replace function public.get_app_session_expiry()
returns timestamptz
language sql stable security invoker set search_path = ''
as $$
  select private.get_app_session_expiry();
$$;

revoke execute on function public.get_app_session_expiry() from public, anon;
grant execute on function public.get_app_session_expiry() to authenticated;
