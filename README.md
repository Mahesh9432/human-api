# Human API

**Know before you go.** Ask people who are already at a campus facility, get real observations, and see recent answers in Campus Pulse. This version is intentionally small: four screens, no credits, payments, GPS, admin dashboard, fake responders or proactive status posts.

## Run a real two-device prototype

Requires Node.js 22+. From the project directory:

```bash
npm install
npm run dev
```

Open http://localhost:3000. On two phones connected to the same Wi-Fi as the development computer, open http://COMPUTER_LAN_IP:3000 (find your IP with ipconfig or ip addr; allow port 3000 through the private-network firewall if required). Create two accounts with different email addresses and passwords. Both use the same server and stored data; no simulated replies. Email ownership is not verified; use test credentials for the pilot. The server stores data in .data/state.json, excluded from Git.

1. On phone B, check in at Library.
2. On phone A, ask "Is there a free seat in the library?"
3. On B, open Respond and submit a real observation.
4. On A, watch the answer and Campus Pulse update automatically (polling every two seconds).
5. A third distinct account can submit an agreeing observation to demonstrate community confirmation. Two accounts suffice for one unconfirmed observation, not multi-person agreement.

Check-ins expire after 30 minutes; questions after 10 minutes. Answers remain in Explore but expired questions are omitted from Campus Pulse. A repeated exact question at the same location is reused within its active period. Photos are optional compressed JPEG evidence; do not photograph identifiable people. Community confirmation means matching short responses, not proof; distinct accounts can still collude. Differing responses remain unconfirmed. No proactive status updates.

## Add Gemini

Copy .env.example to .env. Add GEMINI_API_KEY from Google AI Studio and GEMINI_MODEL set to a model available to your account (without the models/ prefix). Restart the server. The server classifies questions, suggests response options, summarizes real observations and can consider optional photos. API key stays server-side. If unavailable, the app uses keyword routing, manual location selection and direct observations. Photos sent to Gemini are external processing; only use appropriate public facility images. AI output is fallible and not an authentication mechanism.

## Enable Google sign-in + shared Firestore

In Firebase console create a project, enable Google under Authentication, create a Web App and Firestore database. Set Firebase configuration values from the web app into .env. Add a server-side service account using GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_SERVICE_ACCOUNT_JSON, never commit credentials. Enable the Email/Password provider as well. No campus code is required. Add the deployment domain to Firebase authorized domains. Deploy the provided Firestore rules to a dedicated prototype project (deny direct client access; server uses Admin SDK). The backend checks Google ID tokens, campus membership and check-in eligibility. Data collections are human_api_v2_profiles and human_api_v2_questions. Clients poll the server; Firestore transactions protect against concurrent duplicate responses. This is a single-campus pilot; a future version can add community IDs and separate memberships. Keep the college code private.

Use HTTPS for public deployments and a Node hosting service that supports a continuously running Express server (e.g. Render or Railway). Configure environment variables in the host dashboard, build with npm install && npm run build, start with npm start. For a production public deployment, use Firebase mode, HTTPS and appropriate moderation/rate limits. Google sign-in requires an authorized origin; use email/password for quick LAN demos. GitHub Pages cannot run this Node backend; the old static Pages link is not a live deployment of this version.

## Project structure

- src/main.jsx — responsive React interface
- src/style.css — warm editorial design system
- server/index.js — HTTP API, validation, authentication and routing
- server/core.js — deterministic freshness, eligibility and agreement rules
- server/store.js — local JSON or Firestore persistence
- server/ai.js — optional Gemini integration
- test/core.test.js — core logic tests
- firestore.rules — server-only Firestore access

## Checks

```bash
npm test
npm run build
npm start
```

Known limits: local JSON mode is single-process; rate limiting is in-memory; name-only accounts are not secure identity; no guarantee that a human observation is accurate; no push notifications, precise location or advanced moderation. Polling is near-real-time, not push. Gemini and Firebase require credentials for live verification. Older platform source is preserved in archive/full-platform.

## Shared hosting
The Express server supports email/password registration with salted scrypt password hashes, random expiring session tokens, and shared questions. Set DATABASE_URL to a private PostgreSQL connection string for durable storage. Without DATABASE_URL or Firebase, the JSON store is shared by clients on the same running server but can be erased on free hosting restarts. Do not use this pilot for sensitive personal data. Email ownership, account recovery and production-grade moderation are not implemented in local account mode. Google sign-in requires Firebase credentials.
