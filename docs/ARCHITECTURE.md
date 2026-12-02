# Architecture

The application presents a shared workspace across dedicated App Router URLs. Typed clients use a JSON API. Server handlers share the same domain representation across a local scenario repository and the live Supabase repository.

```mermaid
flowchart LR
  Browser[Next.js browser UI] --> API[Validated route handlers]
  Browser -->|Authenticate and subscribe| Supabase[Supabase Auth and Realtime]
  API --> Mode{Selected mode}
  Mode -->|Demo| FS[Signed session and local store]
  Mode -->|Live| DB[Postgres RPC and PostGIS]
  API -->|Optional structured calls| AI[Google Gemini]
  API -->|Authenticated photo proxy| Storage[Private evidence bucket]
  DB -->|Restricted change signals| Supabase
```

Question creation validates input and public-place intent, checks the confirmed location, and queries for fresh similar answers. The SQL transaction commits a new question and matching assignments together. A responder’s observation is stored first. Synthesis reads stored, current records and commits against the source version. Concurrent changes invalidate an outdated synthesis attempt.

```mermaid
stateDiagram-v2
    [*] --> Matching
    Matching --> Awaiting: Invitations dispatched
    Matching --> Open: No eligible responder
    Awaiting --> Synthesizing: Observation committed
    Open --> Synthesizing: Observation committed
    Synthesizing --> Answered: Source version matches
    Answered --> Matching: Additional verification
    Awaiting --> Expired: Window closes
    Open --> Expired: Window closes
    Awaiting --> Cancelled: Author cancels
    Answered --> Moderated: Moderator removes question
```

The matching score uses opt-in approximate distance, reputation, recent and category-specific contributions, and hourly invitation load. Community membership, opt-in availability, blocks, quiet hours, and rate caps govern eligibility. Gemini processes display and classification data only. The deterministic engine computes confidence and observation expiry.

Live database signals carry a public or private community identifier or a personal audience identifier. Signal delivery invalidates client state. The UI reconnects through Supabase subscriptions and periodically refreshes the snapshot. Demo polling advances fictional events from a signed session, including a no-observation timeout.

See [database](DATABASE.md) for table and policy details.
