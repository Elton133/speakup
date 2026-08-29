# SpeakUp backend setup

1. Create a Supabase project.
2. Run every file in `migrations/` in filename order. Migrations are incremental; do not rerun only the initial schema on an existing project.
3. Copy `.env.example` to `.env.local` and add the project URL and publishable key.
4. In Supabase Authentication > Providers > Google, enable Google and add the Google client ID and secret.
5. In Google Auth Platform, add the Supabase callback URL shown on that provider page.
6. In Supabase URL Configuration, set the site URL and allow `http://localhost:3000/auth/callback` during development.

Anonymous posts still require an authenticated account. `is_anonymous` controls public attribution; the owner remains available for moderation and account-level abuse controls.

## Current mobile migrations

- `202608290012_notification_preferences.sql` adds per-member notice choices and makes like/comment triggers respect them.
- `202608290013_hidden_posts.sql` persists hidden-feed choices without allowing members to hide their own posts.
- `202608290014_action_trust_discovery.sql` adds outreach operations, volunteer privacy, topic muting, opt-in profile discovery, broader reports, interaction-push state, rate limits, and weighted search RPCs.

Apply all three migrations before testing these features. Expo push delivery requires an EAS project ID; Firebase is not required for the Expo Push Service path used here. Vercel must expose `SUPABASE_SERVICE_ROLE_KEY` to the server routes, while that key must never be placed in an `EXPO_PUBLIC_` variable or shipped in the app.

The moderation desk at `/admin/moderation` now creates outreach plans and controls when they become public. New events begin in `planning`; verify the partner, private logistics, and safeguarding plan before changing them to `confirmed`.

## Create the first administrator

After applying `202608090003_admin_moderation.sql`, run this once in the SQL editor using your Google account email:

```sql
insert into public.user_roles (user_id, role)
select id, 'admin' from auth.users where email = 'you@example.com'
on conflict (user_id) do update set role = excluded.role;
```
