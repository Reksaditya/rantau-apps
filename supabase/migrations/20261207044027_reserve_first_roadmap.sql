-- Starter accounts can retry their first roadmap with one active request per account.
create table private.first_roadmap_reservations (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  reservation_id uuid not null,
  expires_at timestamptz not null
);

alter table private.first_roadmap_reservations enable row level security;
revoke all on private.first_roadmap_reservations from public, anon, authenticated;
grant select, insert, update, delete on private.first_roadmap_reservations to service_role;

create function public.reserve_first_roadmap(member_id uuid)
returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  reserved_id uuid;
begin
  -- Coordinate the slot check with save_roadmap_revision.
  perform pg_advisory_xact_lock(hashtextextended(member_id::text, 1));
  if exists (select 1 from public.roadmaps where user_id = member_id) then
    raise exception 'roadmap_slot_taken' using errcode = '23505';
  end if;

  insert into private.first_roadmap_reservations as current_reservation (user_id, reservation_id, expires_at)
  values (member_id, gen_random_uuid(), clock_timestamp() + interval '3 minutes')
  on conflict (user_id) do update
    set reservation_id = excluded.reservation_id, expires_at = excluded.expires_at
    where current_reservation.expires_at <= clock_timestamp()
  returning reservation_id into reserved_id;

  return reserved_id;
end;
$$;

create function public.release_first_roadmap(member_id uuid, request_id uuid)
returns void
language sql security invoker set search_path = ''
as $$
  delete from private.first_roadmap_reservations
  where user_id = member_id and reservation_id = request_id;
$$;

revoke execute on function public.reserve_first_roadmap(uuid) from public, anon, authenticated;
revoke execute on function public.release_first_roadmap(uuid, uuid) from public, anon, authenticated;
grant execute on function public.reserve_first_roadmap(uuid) to service_role;
grant execute on function public.release_first_roadmap(uuid, uuid) to service_role;
