-- Smart School core schema
-- This migration is designed for Supabase Postgres.
-- All application tables are protected by RLS. User roles are not read from user-editable metadata.

create type public.app_role as enum ('admin', 'teacher', 'student', 'parent');
create type public.attendance_status as enum ('present', 'absent', 'late', 'excused');
create type public.submission_status as enum ('pending', 'submitted', 'reviewed', 'late');
create type public.invoice_status as enum ('draft', 'unpaid', 'partial', 'paid', 'overdue');
create type public.payment_status as enum ('pending', 'succeeded', 'failed', 'refunded');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'student',
  full_name text not null default '',
  phone text,
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.school_classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  grade_level smallint not null check (grade_level between 1 and 12),
  academic_year text not null,
  homeroom_teacher_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (name, academic_year)
);

create table public.subjects (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  subject_code text unique,
  created_at timestamptz not null default now()
);

create table public.class_subjects (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (class_id, subject_id)
);

create table public.students (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null unique references public.profiles(id) on delete cascade,
  student_number text not null unique,
  class_id uuid references public.school_classes(id) on delete set null,
  enrollment_date date not null default current_date,
  status text not null default 'active' check (status in ('active', 'inactive', 'graduated', 'transferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.student_guardians (
  student_id uuid not null references public.students(id) on delete cascade,
  guardian_profile_id uuid not null references public.profiles(id) on delete cascade,
  relationship text not null default 'parent',
  is_primary boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (student_id, guardian_profile_id)
);

create table public.attendance_records (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.school_classes(id) on delete cascade,
  attendance_date date not null default current_date,
  status public.attendance_status not null,
  note text,
  recorded_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (student_id, class_id, attendance_date)
);

create table public.grades (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  class_id uuid not null references public.school_classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  assessment_title text not null,
  term text not null,
  score numeric(6,2) not null check (score >= 0),
  max_score numeric(6,2) not null default 20 check (max_score > 0),
  note text,
  graded_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes(id) on delete cascade,
  subject_id uuid references public.subjects(id) on delete set null,
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  due_at timestamptz,
  attachment_path text,
  created_at timestamptz not null default now()
);

create table public.assignment_submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  answer_text text,
  attachment_path text,
  status public.submission_status not null default 'submitted',
  teacher_feedback text,
  submitted_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (assignment_id, student_id)
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  body text not null,
  audience_roles public.app_role[] not null default array['student', 'parent']::public.app_role[],
  class_id uuid references public.school_classes(id) on delete cascade,
  published_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  subject text not null,
  created_at timestamptz not null default now()
);

create table public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (conversation_id, profile_id)
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete restrict,
  body text not null,
  attachment_path text,
  sent_at timestamptz not null default now()
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  body text not null,
  category text not null default 'general',
  target_url text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.schedule_entries (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes(id) on delete cascade,
  subject_id uuid not null references public.subjects(id) on delete restrict,
  teacher_id uuid not null references public.profiles(id) on delete restrict,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  starts_at time not null,
  ends_at time not null,
  room text,
  created_at timestamptz not null default now(),
  check (ends_at > starts_at)
);

create table public.fee_invoices (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.students(id) on delete cascade,
  title text not null,
  description text,
  amount numeric(12,2) not null check (amount >= 0),
  due_date date,
  status public.invoice_status not null default 'unpaid',
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.fee_invoices(id) on delete cascade,
  amount numeric(12,2) not null check (amount > 0),
  status public.payment_status not null default 'pending',
  payment_reference text,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.school_events (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null,
  description text,
  starts_at timestamptz not null,
  ends_at timestamptz,
  audience_roles public.app_role[] not null default array['admin', 'teacher', 'student', 'parent']::public.app_role[],
  created_at timestamptz not null default now(),
  check (ends_at is null or ends_at >= starts_at)
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  description text,
  subject_id uuid references public.subjects(id) on delete set null,
  class_id uuid references public.school_classes(id) on delete cascade,
  audience_roles public.app_role[] not null default array['student']::public.app_role[],
  file_path text,
  external_url text,
  published_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  check (file_path is not null or external_url is not null)
);

create table public.badges (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  icon text,
  points integer not null default 0 check (points >= 0),
  created_at timestamptz not null default now()
);

create table public.student_badges (
  student_id uuid not null references public.students(id) on delete cascade,
  badge_id uuid not null references public.badges(id) on delete cascade,
  awarded_by uuid references public.profiles(id) on delete set null,
  awarded_at timestamptz not null default now(),
  primary key (student_id, badge_id)
);

create index students_class_id_idx on public.students(class_id);
create index guardians_profile_id_idx on public.student_guardians(guardian_profile_id);
create index attendance_student_date_idx on public.attendance_records(student_id, attendance_date desc);
create index grades_student_subject_idx on public.grades(student_id, subject_id, graded_at desc);
create index assignments_class_due_idx on public.assignments(class_id, due_at);
create index submissions_student_idx on public.assignment_submissions(student_id, submitted_at desc);
create index messages_conversation_time_idx on public.messages(conversation_id, sent_at);
create index notifications_recipient_time_idx on public.notifications(recipient_id, created_at desc);
create index invoices_student_idx on public.fee_invoices(student_id, due_date);
create index payments_invoice_idx on public.payments(invoice_id, created_at desc);
create index schedule_class_day_idx on public.schedule_entries(class_id, day_of_week, starts_at);

create or replace function public.current_user_role()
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

create or replace function public.can_access_student(p_student_id uuid)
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
        or public.current_user_role() = 'admin'
      )
  )
$$;

create or replace function public.can_access_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    p_profile_id = (select auth.uid())
    or public.current_user_role() = 'admin'
    or exists (
      select 1
      from public.students as s
      where s.profile_id = p_profile_id
        and public.can_access_student(s.id)
    )
$$;

create or replace function public.can_access_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    public.current_user_role() = 'admin'
    or exists (
      select 1 from public.class_subjects as cs
      where cs.class_id = p_class_id
        and cs.teacher_id = (select auth.uid())
    )
    or exists (
      select 1 from public.students as s
      where s.class_id = p_class_id
        and public.can_access_student(s.id)
    )
$$;

create or replace function public.is_conversation_participant(p_conversation_id uuid)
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

revoke all on function public.current_user_role() from public, anon;
revoke all on function public.can_access_student(uuid) from public, anon;
revoke all on function public.can_access_profile(uuid) from public, anon;
revoke all on function public.can_access_class(uuid) from public, anon;
revoke all on function public.is_conversation_participant(uuid) from public, anon;
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.can_access_student(uuid) to authenticated;
grant execute on function public.can_access_profile(uuid) to authenticated;
grant execute on function public.can_access_class(uuid) to authenticated;
grant execute on function public.is_conversation_participant(uuid) to authenticated;

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'student'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_auth_user();

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.role is distinct from old.role
     and coalesce(public.current_user_role()::text, '') <> 'admin' then
    raise exception 'Only an administrator can change account roles';
  end if;
  return new;
end;
$$;

create trigger protect_profile_role_before_update
  before update on public.profiles
  for each row execute procedure public.protect_profile_role();

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at before update on public.profiles
for each row execute procedure public.set_updated_at();

create trigger students_set_updated_at before update on public.students
for each row execute procedure public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.school_classes enable row level security;
alter table public.subjects enable row level security;
alter table public.class_subjects enable row level security;
alter table public.students enable row level security;
alter table public.student_guardians enable row level security;
alter table public.attendance_records enable row level security;
alter table public.grades enable row level security;
alter table public.assignments enable row level security;
alter table public.assignment_submissions enable row level security;
alter table public.announcements enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.schedule_entries enable row level security;
alter table public.fee_invoices enable row level security;
alter table public.payments enable row level security;
alter table public.school_events enable row level security;
alter table public.resources enable row level security;
alter table public.badges enable row level security;
alter table public.student_badges enable row level security;

-- New public-schema tables are granted explicitly; RLS still controls every row.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles,
  public.school_classes,
  public.subjects,
  public.class_subjects,
  public.students,
  public.student_guardians,
  public.attendance_records,
  public.grades,
  public.assignments,
  public.assignment_submissions,
  public.announcements,
  public.conversations,
  public.conversation_participants,
  public.messages,
  public.notifications,
  public.schedule_entries,
  public.fee_invoices,
  public.payments,
  public.school_events,
  public.resources,
  public.badges,
  public.student_badges
to authenticated;

create policy profiles_select_related on public.profiles
for select to authenticated
using (public.can_access_profile(id));

create policy profiles_update_self_or_admin on public.profiles
for update to authenticated
using (id = (select auth.uid()) or public.current_user_role() = 'admin')
with check (id = (select auth.uid()) or public.current_user_role() = 'admin');

-- Account deletion is handled through a trusted Auth Admin operation, not a direct table delete.
revoke delete on public.profiles from authenticated;

create policy classes_select_authenticated on public.school_classes
for select to authenticated using (true);
create policy classes_manage_admin on public.school_classes
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy subjects_select_authenticated on public.subjects
for select to authenticated using (true);
create policy subjects_manage_admin on public.subjects
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy class_subjects_select_authenticated on public.class_subjects
for select to authenticated using (true);
create policy class_subjects_manage_admin on public.class_subjects
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy students_select_related on public.students
for select to authenticated using (public.can_access_student(id));
create policy students_manage_admin on public.students
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy guardians_select_related on public.student_guardians
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or guardian_profile_id = (select auth.uid())
  or public.can_access_student(student_id)
);
create policy guardians_manage_admin on public.student_guardians
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy attendance_select_related on public.attendance_records
for select to authenticated
using (public.can_access_student(student_id));
create policy attendance_insert_staff on public.attendance_records
for insert to authenticated
with check (
  (
    public.current_user_role() = 'admin'
    and recorded_by = (select auth.uid())
  )
  or (
    public.current_user_role() = 'teacher'
    and public.can_access_class(attendance_records.class_id)
    and exists (
      select 1 from public.students as s
      where s.id = attendance_records.student_id
        and s.class_id = attendance_records.class_id
    )
    and recorded_by = (select auth.uid())
  )
);
create policy attendance_update_staff on public.attendance_records
for update to authenticated
using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and public.can_access_class(attendance_records.class_id))
)
with check (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and public.can_access_class(attendance_records.class_id))
);
create policy attendance_delete_admin on public.attendance_records
for delete to authenticated
using (public.current_user_role() = 'admin');

create policy grades_select_related on public.grades
for select to authenticated using (public.can_access_student(student_id));
create policy grades_manage_staff on public.grades
for all to authenticated
using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and public.can_access_class(class_id))
)
with check (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and public.can_access_class(class_id)
    and teacher_id = (select auth.uid())
  )
);

create policy assignments_select_class on public.assignments
for select to authenticated using (public.can_access_class(class_id));
create policy assignments_manage_staff on public.assignments
for all to authenticated
using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and public.can_access_class(class_id))
)
with check (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and public.can_access_class(class_id)
    and created_by = (select auth.uid())
  )
);

create policy submissions_select_related on public.assignment_submissions
for select to authenticated using (public.can_access_student(student_id));
create policy submissions_insert_student on public.assignment_submissions
for insert to authenticated
with check (
  exists (
    select 1 from public.students as s
    where s.id = student_id
      and s.profile_id = (select auth.uid())
      and exists (
        select 1 from public.assignments as a
        where a.id = assignment_id
          and a.class_id = s.class_id
      )
  )
);
create policy submissions_update_staff on public.assignment_submissions
for update to authenticated
using (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.assignments as a
      where a.id = assignment_id
        and public.can_access_class(a.class_id)
    )
  )
)
with check (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and exists (
      select 1 from public.assignments as a
      where a.id = assignment_id
        and public.can_access_class(a.class_id)
    )
  )
);

create policy announcements_select_audience on public.announcements
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or audience_roles @> array[public.current_user_role()]::public.app_role[]
  or (class_id is not null and public.can_access_class(class_id))
);
create policy announcements_manage_admin on public.announcements
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin' and created_by = (select auth.uid()));

create policy conversations_select_participants on public.conversations
for select to authenticated
using (created_by = (select auth.uid()) or public.is_conversation_participant(id));
create policy conversations_insert_self on public.conversations
for insert to authenticated
with check (created_by = (select auth.uid()));
create policy conversations_delete_admin_or_creator on public.conversations
for delete to authenticated
using (created_by = (select auth.uid()) or public.current_user_role() = 'admin');

create policy participants_select_self on public.conversation_participants
for select to authenticated
using (
  profile_id = (select auth.uid())
  or public.is_conversation_participant(conversation_id)
);
create policy participants_insert_creator_or_self on public.conversation_participants
for insert to authenticated
with check (
  exists (
    select 1 from public.conversations as c
    where c.id = conversation_id
      and c.created_by = (select auth.uid())
  )
  or public.is_conversation_participant(conversation_id)
);
create policy participants_delete_creator_or_self on public.conversation_participants
for delete to authenticated
using (
  profile_id = (select auth.uid())
  or exists (
    select 1 from public.conversations as c
    where c.id = conversation_id
      and c.created_by = (select auth.uid())
  )
);

create policy messages_select_participants on public.messages
for select to authenticated
using (public.is_conversation_participant(conversation_id));
create policy messages_insert_participants on public.messages
for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and public.is_conversation_participant(conversation_id)
);
create policy messages_delete_sender_or_admin on public.messages
for delete to authenticated
using (sender_id = (select auth.uid()) or public.current_user_role() = 'admin');

create policy notifications_select_own on public.notifications
for select to authenticated
using (recipient_id = (select auth.uid()));
create policy notifications_update_own on public.notifications
for update to authenticated
using (recipient_id = (select auth.uid()))
with check (recipient_id = (select auth.uid()));
create policy notifications_insert_admin on public.notifications
for insert to authenticated
with check (public.current_user_role() = 'admin');

create policy schedule_select_class on public.schedule_entries
for select to authenticated using (public.can_access_class(class_id));
create policy schedule_manage_staff on public.schedule_entries
for all to authenticated
using (
  public.current_user_role() = 'admin'
  or (public.current_user_role() = 'teacher' and public.can_access_class(class_id))
)
with check (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and public.can_access_class(class_id)
    and teacher_id = (select auth.uid())
  )
);

create policy invoices_select_related on public.fee_invoices
for select to authenticated using (
  public.current_user_role() = 'admin'
  or exists (
    select 1 from public.students as s
    where s.id = fee_invoices.student_id
      and (
        s.profile_id = (select auth.uid())
        or exists (
          select 1 from public.student_guardians as sg
          where sg.student_id = s.id
            and sg.guardian_profile_id = (select auth.uid())
        )
      )
  )
);
create policy invoices_manage_admin on public.fee_invoices
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy payments_select_related on public.payments
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or exists (
    select 1
    from public.fee_invoices as i
    join public.students as s on s.id = i.student_id
    where i.id = payments.invoice_id
      and (
        s.profile_id = (select auth.uid())
        or exists (
          select 1 from public.student_guardians as sg
          where sg.student_id = s.id
            and sg.guardian_profile_id = (select auth.uid())
        )
      )
  )
);
create policy payments_manage_admin on public.payments
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy events_select_audience on public.school_events
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or audience_roles @> array[public.current_user_role()]::public.app_role[]
);
create policy events_manage_admin on public.school_events
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin' and created_by = (select auth.uid()));

create policy resources_select_audience on public.resources
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or audience_roles @> array[public.current_user_role()]::public.app_role[]
  or (class_id is not null and public.can_access_class(class_id))
);
create policy resources_manage_staff on public.resources
for all to authenticated
using (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and published_by = (select auth.uid())
    and (class_id is null or public.can_access_class(class_id))
  )
)
with check (
  public.current_user_role() = 'admin'
  or (
    public.current_user_role() = 'teacher'
    and published_by = (select auth.uid())
    and (class_id is null or public.can_access_class(class_id))
  )
);

create policy badges_select_authenticated on public.badges
for select to authenticated using (true);
create policy badges_manage_admin on public.badges
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

create policy student_badges_select_related on public.student_badges
for select to authenticated using (public.can_access_student(student_id));
create policy student_badges_manage_admin on public.student_badges
for all to authenticated
using (public.current_user_role() = 'admin')
with check (public.current_user_role() = 'admin');

-- Supabase Data API exposure is granted explicitly for the authenticated role.
-- No anonymous role receives access to school records.
