-- Move SECURITY DEFINER policy helpers out of the exposed public API schema.
-- Public wrappers remain SECURITY INVOKER so RLS policies can call them without exposing definer RPCs.

create or replace function private.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles as p
  where p.id = (select auth.uid())
  limit 1
$$;

create or replace function private.can_access_student(p_student_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.students as s
    where s.id = p_student_id
      and (
        s.profile_id = (select auth.uid())
        or exists (
          select 1 from public.student_guardians as sg
          where sg.student_id = s.id
            and sg.guardian_profile_id = (select auth.uid())
        )
        or exists (
          select 1 from public.class_subjects as cs
          where cs.class_id = s.class_id
            and cs.teacher_id = (select auth.uid())
        )
        or private.current_user_role() = 'admin'
      )
  )
$$;

create or replace function private.can_access_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_profile_id = (select auth.uid())
    or private.current_user_role() = 'admin'
    or exists (
      select 1
      from public.students as s
      where s.profile_id = p_profile_id
        and private.can_access_student(s.id)
    )
$$;

create or replace function private.can_access_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    private.current_user_role() = 'admin'
    or exists (
      select 1 from public.class_subjects as cs
      where cs.class_id = p_class_id
        and cs.teacher_id = (select auth.uid())
    )
    or exists (
      select 1 from public.students as s
      where s.class_id = p_class_id
        and private.can_access_student(s.id)
    )
$$;

create or replace function private.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.conversation_participants as cp
    where cp.conversation_id = p_conversation_id
      and cp.profile_id = (select auth.uid())
  )
  or exists (
    select 1
    from public.conversations as c
    where c.id = p_conversation_id
      and c.created_by = (select auth.uid())
  )
$$;

grant usage on schema private to authenticated;
revoke all on function private.current_user_role() from public, anon;
revoke all on function private.can_access_student(uuid) from public, anon;
revoke all on function private.can_access_profile(uuid) from public, anon;
revoke all on function private.can_access_class(uuid) from public, anon;
revoke all on function private.is_conversation_participant(uuid) from public, anon;
grant execute on function private.current_user_role() to authenticated;
grant execute on function private.can_access_student(uuid) to authenticated;
grant execute on function private.can_access_profile(uuid) to authenticated;
grant execute on function private.can_access_class(uuid) to authenticated;
grant execute on function private.is_conversation_participant(uuid) to authenticated;

create or replace function public.current_user_role()
returns public.app_role
language sql
stable
security invoker
set search_path = ''
as $$ select private.current_user_role() $$;

create or replace function public.can_access_student(p_student_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.can_access_student(p_student_id) $$;

create or replace function public.can_access_profile(p_profile_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.can_access_profile(p_profile_id) $$;

create or replace function public.can_access_class(p_class_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.can_access_class(p_class_id) $$;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$ select private.is_conversation_participant(p_conversation_id) $$;

-- Cover foreign keys that are not already covered by a leading-column index.
create index if not exists school_classes_homeroom_teacher_idx on public.school_classes(homeroom_teacher_id);
create index if not exists class_subjects_subject_idx on public.class_subjects(subject_id);
create index if not exists class_subjects_teacher_idx on public.class_subjects(teacher_id);
create index if not exists attendance_class_idx on public.attendance_records(class_id);
create index if not exists attendance_recorded_by_idx on public.attendance_records(recorded_by);
create index if not exists grades_class_idx on public.grades(class_id);
create index if not exists grades_subject_idx on public.grades(subject_id);
create index if not exists grades_teacher_idx on public.grades(teacher_id);
create index if not exists assignments_created_by_idx on public.assignments(created_by);
create index if not exists assignments_subject_idx on public.assignments(subject_id);
create index if not exists submissions_student_fk_idx on public.assignment_submissions(student_id);
create index if not exists announcements_class_idx on public.announcements(class_id);
create index if not exists announcements_created_by_idx on public.announcements(created_by);
create index if not exists conversations_created_by_idx on public.conversations(created_by);
create index if not exists participants_profile_idx on public.conversation_participants(profile_id);
create index if not exists messages_sender_idx on public.messages(sender_id);
create index if not exists schedule_subject_idx on public.schedule_entries(subject_id);
create index if not exists schedule_teacher_idx on public.schedule_entries(teacher_id);
create index if not exists invoices_created_by_idx on public.fee_invoices(created_by);
create index if not exists events_created_by_idx on public.school_events(created_by);
create index if not exists resources_class_idx on public.resources(class_id);
create index if not exists resources_subject_idx on public.resources(subject_id);
create index if not exists resources_published_by_idx on public.resources(published_by);
create index if not exists student_badges_badge_idx on public.student_badges(badge_id);
create index if not exists student_badges_awarded_by_idx on public.student_badges(awarded_by);
