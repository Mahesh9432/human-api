# Human API

**The real world, now searchable.** Human API connects questions about public places to people who can observe current conditions. It was built around Pune and supports submissions in English, Hindi, and Marathi.

[Open the browser demo](https://mahesh9432.github.io/human-api/).

Search engines can find a library’s hours. Human API can ask available members of that library’s community whether there is room to study now. The answer shows the time, contributing observations, disagreements, and a descriptive confidence level.

## Run locally

Use Node.js 22 or later.

```bash
npm ci
npm run dev
```

Open http://localhost:3000 for the landing page, http://localhost:3000/app for the workspace, or http://localhost:3000/demo for the six interactive scenarios. Demo mode starts without credentials. It contains three fictional communities, 21 fictional users, 26 public-place examples, 42 questions and over 80 observations. Use fictional credentials when testing registration.

## What is included

- Next.js App Router and React workspaces for search, feeds, questions, responders, maps, communities, rankings, saved places, activity, notification preferences, and privacy controls.
- PostGIS responder matching with consent, recent approximate presence, community membership, experience, availability, notification limits, blocking, and quiet hours.
- Supabase Auth, Postgres, Storage, and Realtime. Live writes are mediated by server-side commands. Browser subscriptions receive access-controlled change signals and fetch canonical data through the API.
- Gemini classification, synthesis, translation, and photo context through the Google Gen AI SDK. The app validates structured output and can display stored observations when Gemini is unavailable.
- Deterministic confidence and freshness rules, private evidence access, moderation, account controls, contribution points, and achievements.
- Leaflet public-place clustering and list views, Recharts activity, Motion network transitions, installed-font Geist, theme switching, voice dictation and read-aloud where supported, and a PWA offline page.

## GitHub Pages demo

Run `npm run build:pages` and commit the generated `index.html`, `pages-assets/`, and `.nojekyll` files to update the GitHub Pages site. The browser build uses the same screens and fictional scenarios, with demo state stored locally in each browser. Use the Next.js deployment for shared observations, live authentication, and Gemini.

## Configure live mode

Copy `.env.example` to `.env.local`. Set `NEXT_PUBLIC_DEMO_MODE=false` and provide all three Supabase values.

| Variable | Use |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Application origin for OAuth and email confirmation. Use the exact HTTPS deployment origin in production. |
| `NEXT_PUBLIC_DEMO_MODE` | Defaults to demo. The explicit value `false` plus Supabase configuration enables live mode. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase publishable or legacy anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Private server credential for guarded database RPCs and evidence access. |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Optional private API key and model identifier for Google Gen AI. Choose a model with structured-output and multimodal support. |
| `NEXT_PUBLIC_GOOGLE_OAUTH` | Optional Google sign-in. Enable the provider in Supabase first. |
| `DEMO_SESSION_SECRET`, `DEMO_DATA_DIR` | Optional stable demo signing key and writable demo-state directory. |
| `NEXT_PUBLIC_MAP_TILE_URL`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | Optional OSM-compatible tile URL and attribution. See the provider’s terms. |
| `CRON_SECRET` | Bearer secret for the expiration and cleanup endpoint. |

Create a Supabase project or start a local Supabase stack, then apply the migrations. Configure Auth Site URL and the allowed `/auth/callback` redirect. Sign up the first user and confirm their email. From a trusted SQL session, grant that account the administrator role.

```bash
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push
```

```sql
update public.profiles set role = 'admin'
where id = 'YOUR_CONFIRMED_AUTH_USER_UUID';
```

Create a community and add public places through its detail view. For a two-account pilot, join the same community as the responder, enable availability, ask from the other account, then submit an observation from the request. See [deployment](docs/DEPLOYMENT.md) for Vercel configuration.

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

Use `HUMAN_API_TEST_PRODUCTION=1 npm run test:e2e` after building to run the browser suite against the production server. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` if using a system Chromium. On a migrated disposable database, `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f tests/database.sql` checks PostGIS matching, authorization, grounding, scoring, and RLS inside a rollback transaction.

## Repository layout

```text
app/                  App Router pages, route guards, Auth callback, JSON API
components/           Landing, workspace, question, map, demo, and admin interfaces
lib/                  Domain rules, repositories, Supabase adapter, Gemini, fictional seeds
public/               PWA manifest, icons, service worker, and offline page
supabase/             Local configuration and migration files
tests/                TypeScript tests, Playwright specs, and PostgreSQL assertions
docs/                 Architecture, operations, API, and presentation
```

## Current limits and roadmap

- Demo sessions use signed cookies and local files. Serverless instances can lose local state. The demo uses deterministic scripted answers, with no real-world claims.
- Live Gemini and Supabase hosted integration require your credentials and project. SQL verification can run against a local PostgreSQL/PostGIS instance with Supabase-compatible Auth and Storage schemas.
- Browser speech support depends on the device and browser. Without Gemini, translation is limited to a few canned phrases and observations retain their original language.
- Weekly challenges track helpful ratings, and the activity page shows the current participation streak. Scheduled briefing delivery and push when the app is closed are future features. The daily briefing is available on the Saved page.
- Duplicate discovery is location-scoped text similarity, with optional Gemini normalization. Live feed pagination currently operates within a bounded recent window.
- Before running a public pilot, validate data retention, load, email delivery, the selected tile provider, human moderation coverage, and accessibility with actual participants.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [API](docs/API.md) · [Database](docs/DATABASE.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md) · [Hackathon demo script](docs/HACKATHON_DEMO.md) · [Product vision](docs/PRODUCT_VISION.md)
