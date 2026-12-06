-- Give a signed-in Google account coordinator access to the LIVE workspace.
-- 1. Sign in once with Google on the deployed site so the user exists.
-- 2. Replace the email below and run this in Supabase Dashboard > SQL Editor.
-- 3. The user signs out and in again to refresh their token.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"resqnet_role": "coordinator"}'::jsonb
where email = 'coordinator@example.com';
