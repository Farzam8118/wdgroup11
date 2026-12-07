-- Enforce class-specific visibility for announcements and resources.
drop policy if exists announcements_select_audience on public.announcements;
create policy announcements_select_audience on public.announcements
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or (
    audience_roles @> array[public.current_user_role()]::public.app_role[]
    and (
      class_id is null
      or public.can_access_class(class_id)
    )
  )
);

drop policy if exists resources_select_audience on public.resources;
create policy resources_select_audience on public.resources
for select to authenticated
using (
  public.current_user_role() = 'admin'
  or (
    audience_roles @> array[public.current_user_role()]::public.app_role[]
    and (
      class_id is null
      or public.can_access_class(class_id)
    )
  )
);

-- Private trigger helpers create per-recipient notification rows.
create or replace function private.notify_announcement_recipients()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id, title, body, category, target_url
  )
  select
    p.id,
    new.title,
    new.body,
    'announcement',
    case p.role
      when 'admin' then '/school-panel/#announcements'
      when 'student' then '/student-panel/#notifications'
      when 'parent' then '/parent-panel/#notifications'
      else '/school-panel/#announcements'
    end
  from public.profiles as p
  where p.id <> new.created_by
    and new.audience_roles @> array[p.role]::public.app_role[]
    and (
      new.class_id is null
      or p.role = 'admin'
      or (
        p.role = 'student'
        and exists (
          select 1 from public.students as s
          where s.profile_id = p.id and s.class_id = new.class_id
        )
      )
      or (
        p.role = 'parent'
        and exists (
          select 1
          from public.student_guardians as sg
          join public.students as s on s.id = sg.student_id
          where sg.guardian_profile_id = p.id
            and s.class_id = new.class_id
        )
      )
      or (
        p.role = 'teacher'
        and exists (
          select 1 from public.class_subjects as cs
          where cs.teacher_id = p.id and cs.class_id = new.class_id
        )
      )
    );
  return new;
end;
$$;

create or replace function private.notify_event_recipients()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (
    recipient_id, title, body, category, target_url
  )
  select
    p.id,
    new.title,
    coalesce(new.description, 'رویداد جدیدی در تقویم مدرسه ثبت شد.'),
    'event',
    case p.role
      when 'student' then '/student-panel/#schedule'
      when 'parent' then '/parent-panel/#schedule'
      else '/school-panel/#reports'
    end
  from public.profiles as p
  where p.id <> new.created_by
    and new.audience_roles @> array[p.role]::public.app_role[];
  return new;
end;
$$;

create or replace function private.notify_conversation_recipients()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  conversation_subject text;
begin
  select c.subject into conversation_subject
  from public.conversations as c
  where c.id = new.conversation_id;

  insert into public.notifications (
    recipient_id, title, body, category, target_url
  )
  select
    cp.profile_id,
    coalesce(conversation_subject, 'پیام جدید'),
    new.body,
    'message',
    case p.role
      when 'student' then '/student-panel/#messages'
      when 'parent' then '/parent-panel/#messages'
      else '/school-panel/#messages'
    end
  from public.conversation_participants as cp
  join public.profiles as p on p.id = cp.profile_id
  where cp.conversation_id = new.conversation_id
    and cp.profile_id <> new.sender_id;
  return new;
end;
$$;

revoke all on function private.notify_announcement_recipients() from public, anon, authenticated;
revoke all on function private.notify_event_recipients() from public, anon, authenticated;
revoke all on function private.notify_conversation_recipients() from public, anon, authenticated;

drop trigger if exists notify_announcement_recipients_after_insert on public.announcements;
create trigger notify_announcement_recipients_after_insert
after insert on public.announcements
for each row execute function private.notify_announcement_recipients();

drop trigger if exists notify_event_recipients_after_insert on public.school_events;
create trigger notify_event_recipients_after_insert
after insert on public.school_events
for each row execute function private.notify_event_recipients();

drop trigger if exists notify_conversation_recipients_after_insert on public.messages;
create trigger notify_conversation_recipients_after_insert
after insert on public.messages
for each row execute function private.notify_conversation_recipients();

-- Enable Realtime events for message and notification feeds when the publication exists.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'notifications'
    ) then
      execute 'alter publication supabase_realtime add table public.notifications';
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime'
        and schemaname = 'public'
        and tablename = 'messages'
    ) then
      execute 'alter publication supabase_realtime add table public.messages';
    end if;
  end if;
end;
$$;
