create table if not exists public.attendance_qr_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.school_classes(id) on delete cascade,
  created_by uuid not null references public.profiles(id) on delete restrict,
  token_hash text not null unique,
  expires_at timestamptz not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists attendance_qr_sessions_active_expiry_idx
  on public.attendance_qr_sessions (class_id, expires_at)
  where active = true;

create table if not exists public.attendance_qr_checkins (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.attendance_qr_sessions(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  attendance_record_id uuid references public.attendance_records(id) on delete set null,
  checked_in_at timestamptz not null default now(),
  unique (session_id, student_id)
);

create index if not exists attendance_qr_checkins_student_idx
  on public.attendance_qr_checkins (student_id, checked_in_at desc);

alter table public.attendance_qr_sessions enable row level security;
alter table public.attendance_qr_checkins enable row level security;

comment on table public.attendance_qr_sessions is
  'Short-lived attendance QR sessions. Access is mediated by the qr-attendance Edge Function; no client policies are intentionally defined.';
comment on table public.attendance_qr_checkins is
  'Idempotency ledger for QR attendance check-ins. Service-role access only through the qr-attendance Edge Function.';
