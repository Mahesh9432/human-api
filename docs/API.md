# HTTP API

The API lives under `/api`. JSON successes use `{ "data": ... }`. Failures use `{ "error": { "message": "...", "details": ... } }`. Mutations use a JSON body when needed. Requests from browsers use the same site, and application responses use private, no-store caching.

Live mode requires a Supabase Auth session for workspace calls. Demo mode uses a signed, HTTP-only session cookie. All IDs are UUIDs unless a community lookup uses its slug.

| Area | Endpoints |
| --- | --- |
| Status | `GET /health`, `GET /config`, `GET /state`, `GET /categories` |
| Authentication | `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/guest`, `/auth/google` |
| Questions | `GET/POST /questions`, `GET/PATCH/DELETE /questions/:id`, `POST /questions/:id/{verify,cancel,save,report}` |
| Observations | `GET/POST /questions/:id/responses`, `GET /questions/:id/evidence/:observationId`, `POST /responses/:id/{rate,report}` |
| AI | `POST /ai/{classify,refine-question,synthesize,translate,analyze-evidence}` |
| Matching | `POST /matching/dispatch`, `GET /matching/requests`, `POST /matching/requests/:id/{accept,decline}` |
| Communities | `GET/POST /communities`, `GET /communities/:id`, `POST /communities/:id/{join,leave,invite,announcement,moderator}` |
| Locations | `GET/POST /locations`, `GET /locations/nearby`, `POST /locations/:id/save`, `POST /presence/update`, `DELETE /presence` |
| Notifications | `GET /notifications`, `PATCH /notifications/:id`, `POST /notifications/read-all` |
| Profile | `GET/PATCH /profile`, `GET /profile/{activity,achievements}`, `POST /profile/{block,close}`, `GET /leaderboard` |
| Administration | `GET /admin/{users,reports,communities,analytics}`, `PATCH /admin/users/:id`, `PATCH /admin/reports/:id`, `PATCH /admin/config` |
| Maintenance | `POST /demo/reset` in demo mode, `GET /cron/expire` with bearer authentication |

A question requires `text`, `locationId` and a supported `language` if supplied. Optional fields are `category` and a JPEG/PNG/WebP data URL for classification. `scenario` is accepted in demo mode. The create response includes `question` and `reused`.

Post an observation as `{ "text": "I counted seven seats.", "verdict": "yes", "count": 7, "language": "en" }`. Evidence data URLs are optional and limited to 800,000 decoded bytes. Valid verdicts are `yes`, `no`, `unsure`, and `note`. Author ratings use `rating` from 1 through 5, and reports require a `reason`.

Question list filters accept `category`, `query`, `limit`, and `offset` within the recent feed window. Nearby public locations accept `lat`, `lng`, and a radius in metres. Presence coordinates are rounded to 0.01 degrees on the server and expire after 30 minutes.

Status codes include 201 for creation, 401 for missing authentication, 403 for access restrictions, 404 for unavailable records, 409 for invalid transitions, 422 for invalid content, and 429 for rate limits.
