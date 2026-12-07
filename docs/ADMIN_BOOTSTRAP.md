# First Administrator Setup

The school database and role-based login are already provisioned in the linked Supabase project.

## 1. Create the first administrator account

Open the project's Supabase dashboard:

https://supabase.com/dashboard/project/ceowhlzrghslnvffyugb

1. Open **Authentication → Users**.
2. Select **Add user**.
3. Enter the administrator's email address and a strong temporary password.
4. Confirm the email for this first administrator account.

The `on_auth_user_created` trigger creates a matching row in `public.profiles` with the default role `student` for accounts created after the trigger was installed. Older Auth accounts may not have a profile row; the upsert below handles both cases.

## 2. Promote that account to administrator

Open **SQL Editor** in the same project and run the following query after replacing both placeholders:

\`\`\`sql
insert into public.profiles (id, role, full_name)
select id, 'admin'::public.app_role, 'ADMIN_DISPLAY_NAME'
from auth.users
where lower(email) = lower('ADMIN_EMAIL_HERE')
on conflict (id) do update
set role = excluded.role,
    full_name = excluded.full_name;
\`\`\`

The migration allows this trusted SQL-editor operation and the server-side account-provisioning function to assign roles. Ordinary signed-in users cannot change their own role through the public API.

Verify that exactly one profile was updated and that its role is \`admin\`.

## 3. Sign in

1. Open the Vercel Preview or the app's landing page.
2. Choose **مدیر مدرسه**.
3. Enter the email address and password created in step 1.
4. The app checks the authenticated account's database role before opening the admin panel.

## 4. Create school accounts

Once the first administrator can sign in, use **افزودن دانش‌آموز**, **افزودن معلم**, and **افزودن والد** in the admin panel.

The administrator account-creation operation runs in the Supabase Edge Function \`admin-create-user\`. Its service-role credential stays on the server and is not included in browser JavaScript.

For student accounts, provide a unique student number. A class and a parent-to-student link can also be selected. Account creation currently requires an email and a password of at least 10 characters.

## Important notes

- The browser uses only the Supabase publishable key. Never put a Supabase \`service_role\` or secret key in HTML, CSS, JavaScript, GitHub, or Vercel public variables.
- School records are protected by Row Level Security (RLS). Do not disable RLS to fix a permission error.
- The current login UI uses the exact email address and password stored in Supabase Auth. `admin` is a role, not a username or default password. Phone sign-in is not enabled in this deployment.
- The database schema is provisioned, but the original hard-coded sample content in the student and parent panels is being migrated to live database reads in subsequent development steps.
