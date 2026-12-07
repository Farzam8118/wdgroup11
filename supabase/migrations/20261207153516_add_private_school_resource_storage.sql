insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-files',
  'school-files',
  false,
  20971520,
  array[
    'application/pdf',
    'image/jpeg',
    'image/png',
    'image/webp',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "school_files_read_linked_resources" on storage.objects;
create policy "school_files_read_linked_resources"
on storage.objects
for select
to authenticated
using (
  bucket_id = 'school-files'
  and exists (
    select 1
    from public.resources r
    where r.file_path = storage.objects.name
  )
);

drop policy if exists "school_staff_upload_own_school_files" on storage.objects;
create policy "school_staff_upload_own_school_files"
on storage.objects
for insert
to authenticated
with check (
  bucket_id = 'school-files'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and public.current_user_role() in ('admin'::public.app_role, 'teacher'::public.app_role)
);

drop policy if exists "school_staff_delete_own_files" on storage.objects;
create policy "school_staff_delete_own_files"
on storage.objects
for delete
to authenticated
using (
  bucket_id = 'school-files'
  and (
    public.current_user_role() = 'admin'::public.app_role
    or (
      public.current_user_role() = 'teacher'::public.app_role
      and (storage.foldername(name))[1] = (select auth.uid())::text
    )
  )
);
