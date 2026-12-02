# Deployment

## Local and staging

Run `npm ci`, then `npm run dev` for the credential-free demo. To test live mode, configure a local or managed Supabase instance and follow the README environment table. Apply both Supabase migrations before enabling the web app’s live mode.

## Vercel

1. Import the repository into a Vercel project you control. Set the framework preset to Next.js and choose Node.js 22 or later.
2. Set `NEXT_PUBLIC_APP_URL` to the deployment origin. For a demonstration deployment, set `NEXT_PUBLIC_DEMO_MODE=true` and set a strong `DEMO_SESSION_SECRET`. Session files may be unavailable across serverless instances.
3. For live mode add the Supabase URL, publishable key, and private service-role key. Apply migrations and add the origin and `/auth/callback` URL in Supabase Auth. Enable Google in Supabase before enabling its login action.
4. Optionally set `GEMINI_API_KEY` and `GEMINI_MODEL`. Configure `CRON_SECRET` so the daily Vercel cron can clean up expired records. Match eligibility and the feed also evaluate expiration on read.
5. Run `npm run check` and `npm run test:e2e` before publishing. Verify login, a two-account response flow and question access using a staging project. For sustained map traffic, configure a compatible tile provider and its required attribution.

There are no default administrator accounts. Grant the first role through a trusted database session. Vercel and Supabase deployment require the owner’s explicit authorization.
