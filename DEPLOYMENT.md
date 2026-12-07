# Deployment and first-run checklist

## A. Bootstrap the first System Administrator
1. Open the Supabase project dashboard.
2. Go to Authentication → Users → Add user.
3. Create the first administrator with a Directorate-approved email and a unique temporary password (12+ characters). Do not send passwords through group chats.
4. Copy the new Auth user's UUID.
5. In SQL Editor, run (replace the two placeholders):

```sql
insert into public.profiles (user_id, full_name, role, is_active, must_change_password)
values ('AUTH_USER_UUID_HERE', 'ADMINISTRATOR FULL NAME', 'system_admin', true, false);
```

6. Sign in to the application with that email and password.

## B. Import the district directory
1. Fill `templates/circuits_import_template.csv` with the approved circuit list.
2. Import circuits into `public.circuits` first.
3. Fill `templates/schools_import_template.csv` with the official 200-school register, including each school's correct `circuit_code` mapping.
4. Import schools into `public.schools`, mapping `circuit_code` to the corresponding circuit UUID. Use the Supabase Table Editor import or a reviewed SQL import.
5. Verify exactly 200 active schools and check circuit allocations before account creation.

## C. Deploy the account provisioning function
Deploy `supabase/functions/admin-create-user/index.ts` under the function name `admin-create-user`. Keep JWT verification enabled. The function uses the standard Supabase Edge Function environment variables and checks the caller's active `system_admin` profile before using the server-side Admin Auth API.

## D. Configure the frontend
- Copy `.env.example` to `.env` for local development.
- Use the Supabase project URL and publishable key only.
- Build with `npm install` then `npm run build`.
- Deploy the generated `dist/` folder to a static host approved by the Directorate. Cloudflare Pages is a candidate for a free static frontend; connect the Git repository, set build command `npm run build`, output directory `dist`, and add the two `VITE_` variables.
- Do not use Vercel Hobby for an official government production service without confirming its personal/non-commercial eligibility. Use an institution-approved plan/host if needed.

## E. Before live data
- Validate permissions with test accounts for each role and two different schools.
- Verify that School A cannot access School B's records, including direct API requests.
- Set up independent scheduled database backups and test restoration.
- Agree data retention, breach response, user offboarding and access review processes.
- Complete the Directorate's data protection and legal review before entering identifiable pupil records.
