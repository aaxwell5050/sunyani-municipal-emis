# Sunyani Municipal Education Management Information System (SM-EMIS)

A role-based school data management application for the Sunyani Municipal Education Directorate.

## Included
- Supabase authentication (email/password)
- Role-aware dashboard and navigation
- School directory, student, teacher, infrastructure, enrolment and submission modules
- CSV export
- Admin-only account provisioning UI
- Supabase Edge Function source for secure user creation
- SQL schema and RLS were installed directly in the connected Supabase project

## Supabase project
- Project ref: `rbvdmmxbcilcktzcpkre`
- URL: `https://rbvdmmxbcilcktzcpkre.supabase.co`
- Region: `eu-west-1`

## Run locally
1. Install Node.js 22 or later.
2. Copy `.env.example` to `.env`.
3. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
4. Run `npm install`.
5. Run `npm run dev`.
6. Run `npm run build` before deployment.

The browser app must only use the Supabase publishable key. Never place a service-role or secret key in `.env` or frontend code.

## Bootstrap the first System Administrator
There is deliberately no public sign-up page. Create the first Auth user manually in Supabase Dashboard → Authentication → Users → Add user. Then copy that Auth user's UUID and run this SQL in the SQL Editor, replacing the placeholders:

```sql
insert into public.profiles (user_id, full_name, role, is_active, must_change_password)
values ('AUTH_USER_UUID_HERE', 'SYSTEM ADMINISTRATOR NAME', 'system_admin', true, false);
```

Use a strong, unique password and enable MFA where available. Do not share passwords in chat or put them in this repository.

## Deploy the secure account-creation function
Deploy `supabase/functions/admin-create-user/index.ts` as the Supabase Edge Function named `admin-create-user` with JWT verification enabled. Supabase's server-side function environment must have its standard `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` secrets. The function validates the caller's live Auth session and checks the active `system_admin` profile before creating an Auth user and profile. The service-role key is never sent to the browser.

## Load official school directory
Import the verified school register into `public.schools` and circuit names into `public.circuits` before issuing accounts. Do not create placeholder schools: use the Directorate's official school names, EMIS codes, school types, ownership and circuit assignments. The application currently contains no invented school records.

## Important production controls
- RLS is enabled on all exposed tables.
- School staff can only read/write their own school's records.
- Circuit supervisors can read records for schools in their assigned circuit.
- District roles can read municipality-wide data.
- Direct deletes of core school data are restricted to System Administrator; deletions are audited.
- Before live student data is entered, confirm Data Protection Act 2012 (Act 843) compliance, access approvals, backups, retention rules and incident response with the Directorate.
- Supabase Free projects are not a guaranteed production SLA and do not include automatic backups. Set up scheduled off-platform backups and a funded continuity plan.

## Known next steps
- Import official 200-school register and circuit list.
- Bootstrap System Administrator.
- Deploy the Edge Function.
- Provision Director, Planning Officer, Circuit Supervisors and school users.
- Add formal approval/sign-off workflow, PDF reports, Excel exports and scheduled backup automation before full production use.
