-- Shared access rules use the authenticated account and its current subscription.
create schema if not exists private;
grant usage on schema private to authenticated;

create or replace function private.plan_for(member_id uuid)
returns text language sql stable set search_path = '' as $$
  select coalesce((select s.plan_tier from public.subscriptions s
    where s.user_id = member_id and s.status = 'active'), 'starter');
$$;
revoke execute on function private.plan_for(uuid) from public;
grant execute on function private.plan_for(uuid) to authenticated;

-- Existing records are revisions of the account's single roadmap. Preserve IDs and task links.
with ranked as (
  select id, row_number() over (partition by user_id order by version, created_at, id) as ordinal
  from public.roadmaps
)
update public.roadmaps r set version = ranked.ordinal from ranked
where r.id = ranked.id and r.version <> ranked.ordinal;
create unique index if not exists roadmaps_account_version on public.roadmaps(user_id, version);

create or replace function private.can_read_roadmap(member_id uuid, document_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select member_id = (select auth.uid()) and
    (private.plan_for(member_id) <> 'starter' or document_id =
      (select id from public.roadmaps where user_id = member_id order by version desc limit 1));
$$;
revoke execute on function private.can_read_roadmap(uuid, uuid) from public;
grant execute on function private.can_read_roadmap(uuid, uuid) to authenticated;

alter policy roadmaps_select_own on public.roadmaps to authenticated
  using (private.can_read_roadmap(user_id, id));
alter policy roadmap_stages_select_own on public.roadmap_stages to authenticated
  using (private.can_read_roadmap(user_id, roadmap_id)
    and (stage_order <= 3 or private.plan_for(user_id) <> 'starter'));
alter policy roadmap_tasks_select_own on public.roadmap_tasks to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.roadmap_stages s where s.id = stage_id and s.roadmap_id = roadmap_tasks.roadmap_id
  ));

revoke select, insert, update, delete on public.roadmaps from anon, authenticated;
grant select (id, user_id, version, title, business_name, business_stage, industry_category,
  target_customer, operational_location, estimated_capital, business_summary, disclaimer_note,
  progress_percentage, created_at, updated_at) on public.roadmaps to authenticated;
revoke insert, update, delete on public.roadmap_stages, public.roadmap_tasks,
  public.usage_records, public.subscriptions from anon, authenticated;

-- Only the server can save generated content. Both calls and writes are checked against current access.
create or replace function public.save_roadmap_revision(member_id uuid, is_revision boolean,
  form jsonb, result jsonb)
returns table (roadmap_id uuid, version integer)
language plpgsql set search_path = '' as $$
declare
  previous public.roadmaps%rowtype;
  new_id uuid;
  new_version integer;
  stage_row record;
  stage_id_value uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(member_id::text, 1));
  select * into previous from public.roadmaps r where r.user_id = member_id order by r.version desc limit 1;
  if previous.id is not null and (not is_revision or private.plan_for(member_id) = 'starter') then
    raise exception 'roadmap_slot_taken' using errcode = '23505';
  end if;
  if previous.id is null and is_revision then raise no_data_found; end if;
  if previous.id is not null and lower(btrim(previous.business_name)) <> lower(btrim(form->>'business_name')) then
    raise exception 'revision_business_mismatch' using errcode = '22023';
  end if;
  new_version := coalesce(previous.version, 0) + 1;

  insert into public.roadmaps (
    user_id, version, title, business_name, business_stage, industry_category, target_customer,
    operational_location, estimated_capital, input_payload, business_summary, problem_opportunity_analysis,
    target_market_analysis, validation_or_evaluation, value_proposition, business_model_revenue,
    capital_cost_estimation, marketing_acquisition_strategy, operational_plan, risks_and_mitigation,
    next_priority_actions, disclaimer_note
  ) values (
    member_id, new_version, result->>'title', form->>'business_name', form->>'business_stage',
    form->>'industry_category', form->>'target_customer', form->>'operational_location',
    form->>'estimated_capital', form, result->>'business_summary', result->>'problem_opportunity_analysis',
    result->>'target_market_analysis', result->>'validation_or_evaluation', result->>'value_proposition',
    result->>'business_model_revenue', result->>'capital_cost_estimation',
    result->>'marketing_acquisition_strategy', result->>'operational_plan',
    result->'risks_and_mitigation', result->'next_priority_actions', result->>'disclaimer_note'
  ) returning id into new_id;

  for stage_row in
    select value as stage_data, ordinality as position
    from jsonb_array_elements(result->'stages') with ordinality
  loop
    insert into public.roadmap_stages (roadmap_id, user_id, stage_order, title, goal, description, estimated_duration)
    values (new_id, member_id, stage_row.position, stage_row.stage_data->>'title',
      stage_row.stage_data->>'goal', stage_row.stage_data->>'description', stage_row.stage_data->>'estimated_duration')
    returning id into stage_id_value;
    insert into public.roadmap_tasks (
      roadmap_id, stage_id, user_id, task_order, title, description, priority,
      estimated_duration, expected_output, success_indicator, dependency
    )
    select new_id, stage_id_value, member_id, ordinality, task->>'title', task->>'description',
      task->>'priority', task->>'estimated_duration', task->>'expected_output',
      task->>'success_indicator', coalesce(nullif(task->>'dependency', ''), 'Tidak ada')
    from jsonb_array_elements(stage_row.stage_data->'tasks') with ordinality as tasks(task, ordinality);
  end loop;
  return query select new_id, new_version;
end;
$$;
revoke execute on function public.save_roadmap_revision(uuid, boolean, jsonb, jsonb) from public, anon, authenticated;
grant usage on schema private to service_role;
grant execute on function private.plan_for(uuid) to service_role;
grant execute on function public.save_roadmap_revision(uuid, boolean, jsonb, jsonb) to service_role;

create or replace function public.set_roadmap_task_status(member_id uuid, task_id uuid, new_status text)
returns table (roadmap_id uuid, progress_percentage integer, completed_tasks integer, total_tasks integer)
language plpgsql set search_path = '' as $$
declare
  target public.roadmap_tasks%rowtype;
  tier text := private.plan_for(member_id);
  done_count integer;
  task_count integer;
  percent_done integer;
begin
  select * into strict target from public.roadmap_tasks t where t.id = task_id and t.user_id = member_id;
  if tier = 'starter' and not exists (
    select 1 from public.roadmap_stages s where id = target.stage_id and stage_order <= 3
      and target.roadmap_id = (select r.id from public.roadmaps r where r.user_id = member_id order by r.version desc limit 1)
  ) then raise insufficient_privilege; end if;
  perform 1 from public.roadmaps where id = target.roadmap_id for update;
  update public.roadmap_tasks set status = new_status, updated_at = now() where id = target.id;
  select count(*) filter (where status = 'completed'), count(*) into done_count, task_count
    from public.roadmap_tasks t where t.roadmap_id = target.roadmap_id;
  percent_done := coalesce(round(100.0 * done_count / nullif(task_count, 0)), 0);
  update public.roadmaps set progress_percentage = percent_done, updated_at = now() where id = target.roadmap_id;
  return query select target.roadmap_id, percent_done, done_count, task_count;
end;
$$;
revoke execute on function public.set_roadmap_task_status(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.set_roadmap_task_status(uuid, uuid, text) to service_role;

-- Maintain the existing RPC signature while deriving fair-use limits from the account on the server.
create or replace function public.check_and_increment_quota(p_user_id uuid, p_feature_key text, p_daily_limit integer)
returns table (allowed boolean, current_used integer, daily_limit integer, remaining integer)
language plpgsql set search_path = '' as $$
declare
  today date := (now() at time zone 'Asia/Jakarta')::date;
  tier text := private.plan_for(p_user_id);
  usage_limit integer;
  used integer;
begin
  usage_limit := case p_feature_key
    when 'ai_assistant_message' then case tier when 'max' then 100 when 'growth' then 30 else 0 end
    when 'roadmap_generation' then case tier when 'max' then 25 when 'growth' then 10 else 2 end
    else 0 end;
  if usage_limit = 0 then return query select false, 0, 0, 0; return; end if;
  insert into public.usage_records as usage (user_id, feature_key, usage_date, used_count)
    values (p_user_id, p_feature_key, today, 1)
  on conflict (user_id, feature_key, usage_date) do update set used_count = usage.used_count + 1, updated_at = now()
    where usage.used_count < usage_limit
  returning used_count into used;
  if used is null then
    return query select false, usage_limit, usage_limit, 0;
  else
    return query select true, used, usage_limit, usage_limit - used;
  end if;
end;
$$;
revoke execute on function public.check_and_increment_quota(uuid, text, integer) from public, anon, authenticated;
grant execute on function public.check_and_increment_quota(uuid, text, integer) to service_role;

create table public.task_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  task_id uuid not null references public.roadmap_tasks(id) on delete cascade,
  file_name text not null,
  mime_type text not null check (mime_type in ('text/plain','application/pdf')),
  document text not null check (length(document) <= 2800000),
  feedback jsonb,
  is_revision boolean not null default false,
  submitted_at timestamptz not null default now()
);
create index task_submissions_user_task_time on public.task_submissions(user_id, task_id, submitted_at desc);
alter table public.task_submissions enable row level security;
revoke all on public.task_submissions from anon, authenticated;
grant select (id,user_id,task_id,file_name,mime_type,is_revision,submitted_at)
  on public.task_submissions to authenticated;
create policy submissions_owner on public.task_submissions for select to authenticated
  using (user_id = (select auth.uid()) and exists (
    select 1 from public.roadmap_tasks t where t.id = task_id and t.user_id = (select auth.uid())
  ));

create or replace function public.reserve_task_submission(member_id uuid, target_task uuid,
  upload_name text, upload_type text, upload_data text)
returns uuid language plpgsql set search_path = '' as $$
declare
  tier text := private.plan_for(member_id);
  stage_number integer;
  target_roadmap uuid;
  has_previous boolean;
  submission_id uuid;
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta';
begin
  perform pg_advisory_xact_lock(hashtextextended(member_id::text, 2));
  select s.stage_order, t.roadmap_id into strict stage_number, target_roadmap
  from public.roadmap_tasks t join public.roadmap_stages s on s.id = t.stage_id
  where t.id = target_task and t.user_id = member_id;

  if tier = 'starter' and (stage_number <> 1 or target_roadmap is distinct from
    (select id from public.roadmaps where user_id = member_id order by version desc limit 1)) then
    raise insufficient_privilege;
  end if;

  delete from public.task_submissions where task_id = target_task and feedback is null
    and submitted_at < now() - interval '5 minutes';
  if exists (select 1 from public.task_submissions where task_id = target_task and feedback is null) then
    raise exception 'submission_in_progress' using errcode = '55006';
  end if;

  select exists (select 1 from public.task_submissions where task_id = target_task and feedback is not null)
    into has_previous;
  if tier = 'starter' and has_previous then raise exception 'starter_submission_limit' using errcode = '23505'; end if;
  if tier = 'growth' and has_previous and (
      select count(*) from public.task_submissions
      where task_id = target_task and is_revision and submitted_at >= day_start
    ) >= 3 then raise exception 'growth_submission_limit' using errcode = '54000'; end if;
  if (
    select count(*) from public.task_submissions where user_id = member_id and submitted_at >= day_start
      and (feedback is not null or submitted_at >= now() - interval '5 minutes')
  ) >= 100 then raise exception 'submission_fair_use' using errcode = '54000'; end if;

  insert into public.task_submissions (user_id, task_id, file_name, mime_type, document, is_revision)
    values (member_id, target_task, upload_name, upload_type, upload_data, has_previous) returning id into submission_id;
  return submission_id;
end;
$$;
revoke execute on function public.reserve_task_submission(uuid, uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.reserve_task_submission(uuid, uuid, text, text, text) to service_role;

-- Store due dates on tasks so reminders remain useful across sessions and devices.
alter table public.roadmap_tasks add column due_on date;
create or replace function public.set_task_reminder(member_id uuid, target_task uuid, reminder_date date)
returns boolean language plpgsql set search_path = '' as $$
begin
  update public.roadmap_tasks t set due_on = reminder_date, updated_at = now()
  from public.roadmap_stages s
  where t.id = target_task and t.user_id = member_id and s.id = t.stage_id
    and (private.plan_for(member_id) <> 'starter' or (
      s.stage_order <= 3 and t.roadmap_id = (select id from public.roadmaps
        where user_id = member_id order by version desc limit 1)
    ));
  return found;
end;
$$;
revoke execute on function public.set_task_reminder(uuid, uuid, date) from public, anon, authenticated;
grant execute on function public.set_task_reminder(uuid, uuid, date) to service_role;

-- An operator links an authenticated account to a real mentor profile before it can use the mentor workspace.
create table public.mentor_staff (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  mentor_id uuid not null unique references public.mentors(id) on delete cascade
);
alter table public.mentor_staff enable row level security;
revoke all on public.mentor_staff from anon, authenticated;
grant select on public.mentor_staff to authenticated;
create policy mentor_staff_self on public.mentor_staff for select to authenticated using (user_id = (select auth.uid()));

create table public.mentor_group_sessions (
  id uuid primary key default gen_random_uuid(),
  mentor_id uuid not null references public.mentors(id) on delete cascade,
  title text not null,
  starts_at timestamptz not null,
  capacity integer not null check (capacity between 2 and 100),
  meeting_url text not null check (meeting_url like 'https://%')
);
create index mentor_group_sessions_start on public.mentor_group_sessions(starts_at);
alter table public.mentor_group_sessions enable row level security;
revoke all on public.mentor_group_sessions from anon, authenticated;
grant select (id,mentor_id,title,starts_at,capacity) on public.mentor_group_sessions to authenticated;
create policy group_sessions_visible on public.mentor_group_sessions for select to authenticated
  using (private.plan_for((select auth.uid())) = 'max'
    or mentor_id in (select mentor_id from public.mentor_staff where user_id = (select auth.uid())));

create table public.mentor_group_registrations (
  user_id uuid not null references public.profiles(id) on delete cascade,
  session_id uuid not null references public.mentor_group_sessions(id) on delete cascade,
  session_month date not null,
  primary key (user_id, session_id),
  unique (user_id, session_month)
);
create index group_registrations_session on public.mentor_group_registrations(session_id);
alter table public.mentor_group_registrations enable row level security;
revoke all on public.mentor_group_registrations from anon, authenticated;
grant select on public.mentor_group_registrations to authenticated;
create policy group_registrations_owner on public.mentor_group_registrations for select to authenticated
  using (user_id = (select auth.uid()) and private.plan_for(user_id) = 'max');

create or replace function public.join_mentor_group(member_id uuid, target_session uuid)
returns void language plpgsql set search_path = '' as $$
declare
  session public.mentor_group_sessions%rowtype;
begin
  if private.plan_for(member_id) <> 'max' then raise insufficient_privilege; end if;
  select * into strict session from public.mentor_group_sessions where id = target_session and starts_at > now() for update;
  if exists (select 1 from public.mentor_group_registrations where user_id = member_id and session_id = target_session)
    then return; end if;
  if (select count(*) from public.mentor_group_registrations where session_id = target_session) >= session.capacity
    then raise exception 'session_full' using errcode = '23514'; end if;
  insert into public.mentor_group_registrations (user_id, session_id, session_month) values (
    member_id, target_session, date_trunc('month', session.starts_at at time zone 'Asia/Jakarta')::date
  );
end;
$$;
revoke execute on function public.join_mentor_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.join_mentor_group(uuid, uuid) to service_role;

create table public.mentor_task_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  submission_id uuid not null references public.task_submissions(id) on delete cascade,
  review_month date not null default date_trunc('month', now() at time zone 'Asia/Jakarta')::date,
  requested_at timestamptz not null default now(),
  reviewer_id uuid references public.mentor_staff(user_id) on delete set null,
  mentor_feedback text check (char_length(mentor_feedback) between 10 and 6000),
  reviewed_at timestamptz,
  unique (user_id, review_month)
);
alter table public.mentor_task_reviews enable row level security;
revoke all on public.mentor_task_reviews from anon, authenticated;
grant select on public.mentor_task_reviews to authenticated;
create policy task_reviews_visible on public.mentor_task_reviews for select to authenticated
  using ((user_id = (select auth.uid()) and private.plan_for(user_id) = 'max') or
    exists (select 1 from public.mentor_staff where user_id = (select auth.uid())));

-- Category and content visibility apply to feed, detail, counters, and all direct database reads.
alter table public.forum_categories add column max_only boolean not null default false;
insert into public.forum_categories (slug,name,description,sort_order,max_only)
values ('komunitas-max','Komunitas Rintis Max','Ruang diskusi khusus anggota Rintis Max.',6,true)
on conflict (slug) do update set max_only = true;

alter policy forum_categories_select_all on public.forum_categories to authenticated
  using (not max_only or private.plan_for((select auth.uid())) = 'max');
alter policy forum_posts_select_authenticated on public.forum_posts to authenticated
  using (exists (select 1 from public.forum_categories c where c.id = category_id));
alter policy forum_posts_insert_own on public.forum_posts to authenticated
  with check (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter'
    and exists (select 1 from public.forum_categories c where c.id = category_id));
alter policy forum_posts_update_own on public.forum_posts to authenticated
  using (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter')
  with check (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter'
    and exists (select 1 from public.forum_categories c where c.id = category_id));
alter policy forum_posts_delete_own on public.forum_posts to authenticated
  using (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter');
alter policy forum_comments_select_authenticated on public.forum_comments to authenticated
  using (exists (select 1 from public.forum_posts p where p.id = post_id));
alter policy forum_comments_insert_own on public.forum_comments to authenticated
  with check (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter'
    and exists (select 1 from public.forum_posts p where p.id = post_id));
alter policy forum_comments_update_own on public.forum_comments to authenticated
  using (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter')
  with check (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter'
    and exists (select 1 from public.forum_posts p where p.id = post_id));
alter policy forum_comments_delete_own on public.forum_comments to authenticated
  using (author_id = (select auth.uid()) and private.plan_for(author_id) <> 'starter');
alter policy forum_votes_select_authenticated on public.forum_votes to authenticated
  using (exists (select 1 from public.forum_posts p where p.id = post_id));
alter policy forum_votes_insert_own on public.forum_votes to authenticated
  with check (user_id = (select auth.uid()) and private.plan_for(user_id) <> 'starter'
    and exists (select 1 from public.forum_posts p where p.id = post_id));
alter policy forum_votes_delete_own on public.forum_votes to authenticated
  using (user_id = (select auth.uid()) and private.plan_for(user_id) <> 'starter');

alter policy ai_conversations_select_own on public.ai_conversations to authenticated
  using (user_id = (select auth.uid()) and private.plan_for(user_id) <> 'starter');
alter policy ai_messages_select_own on public.ai_messages to authenticated
  using (user_id = (select auth.uid()) and private.plan_for(user_id) <> 'starter');

revoke update on public.mentor_availability from anon, authenticated;
revoke insert on public.consultation_bookings from anon, authenticated;
create or replace function public.book_mentor_addon(member_id uuid, target_mentor uuid,
  target_slot uuid, topic text, notes text)
returns public.consultation_bookings language plpgsql set search_path = '' as $$
declare
  booking public.consultation_bookings;
begin
  if private.plan_for(member_id) <> 'max' then raise insufficient_privilege; end if;
  update public.mentor_availability set is_booked = true
    where id = target_slot and mentor_id = target_mentor and not is_booked and slot_start > now();
  if not found then raise no_data_found; end if;
  insert into public.consultation_bookings (user_id, mentor_id, availability_id, business_topic, question_notes, status)
    values (member_id, target_mentor, target_slot, topic, notes, 'confirmed') returning * into booking;
  return booking;
end;
$$;
revoke execute on function public.book_mentor_addon(uuid, uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.book_mentor_addon(uuid, uuid, uuid, text, text) to service_role;


-- Paid members can read complete analysis through an owner-checked helper.
create or replace function private.read_full_roadmap(document_id uuid)
returns setof public.roadmaps language sql stable security definer set search_path = '' as $$
  select r.* from public.roadmaps r where r.id = document_id and r.user_id = (select auth.uid())
    and private.plan_for(r.user_id) <> 'starter';
$$;
revoke execute on function private.read_full_roadmap(uuid) from public;
grant execute on function private.read_full_roadmap(uuid) to authenticated;

create or replace function public.read_full_roadmap(document_id uuid)
returns setof public.roadmaps language sql stable set search_path = '' as $$
  select * from private.read_full_roadmap(document_id);
$$;
revoke execute on function public.read_full_roadmap(uuid) from public, anon;
grant execute on function public.read_full_roadmap(uuid) to authenticated;

revoke insert, update, delete on public.consultation_bookings from anon, authenticated;
create or replace function public.update_mentor_addon(member_id uuid, booking_id uuid, new_status text, notes text)
returns public.consultation_bookings language plpgsql set search_path = '' as $$
declare
  booking public.consultation_bookings;
begin
  if new_status not in ('completed', 'cancelled') then raise invalid_parameter_value; end if;
  update public.consultation_bookings
    set status = new_status, meeting_notes = coalesce(notes, meeting_notes), updated_at = now()
    where id = booking_id and user_id = member_id and status = 'confirmed'
    returning * into booking;
  if not found then raise no_data_found; end if;
  if new_status = 'cancelled' then
    update public.mentor_availability set is_booked = false where id = booking.availability_id;
  end if;
  return booking;
end;
$$;
revoke execute on function public.update_mentor_addon(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.update_mentor_addon(uuid, uuid, text, text) to service_role;

grant select, insert, update, delete on public.task_submissions, public.mentor_staff,
  public.mentor_group_sessions, public.mentor_group_registrations, public.mentor_task_reviews to service_role;

