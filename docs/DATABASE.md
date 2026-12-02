# Database

Apply the migrations in order with the Supabase CLI. The database uses PostGIS, pg_trgm and pgcrypto under the extensions schema.

| Domain | Tables |
| --- | --- |
| Identity | profiles, user_preferences, user_blocks |
| Communities | communities, community_members, community_invitations, public_locations |
| Matching and lifecycle | responder_presence, category_rules, app_configuration, questions, question_assignments |
| Observations and synthesis | responses, response_evidence, synthesized_answers, network_events |
| Personal activity | notifications, saved_items, recent_searches |
| Contributions | achievements, user_achievements, response_ratings, contribution_events |
| Moderation and delivery | reports, audit_logs, api_rate_limits, activity_signals, evidence_cleanup |

`public_locations.geographic_coordinates` and `responder_presence.approximate_location` are PostGIS geography points. Both have GiST indexes. Community boundaries use multipolygons. Presence replaces a single short-lived row per responder. Matching uses membership and optional distance filtering via `ST_DWithin`.

All application tables have RLS enabled. The browser can select only audience-appropriate rows in `activity_signals`. The server calls a restricted service-role RPC that makes actor, membership, blocks, or role checks for the requested operation. Question responses exposed by the API omit responder IDs. Signed-in owners can opt in to sharing approximate presence and see only its expiration time in application responses.

Questions, observations, assignments, and evidence metadata are linked by foreign keys. Unique constraints stop duplicate observations and ratings. Conditional version checks guard synthesis commits. Evidence objects are stored in the private `human-api-evidence` bucket. The application proxies object reads only after database authorization. Cascading evidence metadata deletion queues the object for removal by maintenance.

`supabase/seed.sql` intentionally starts the live dataset empty. Fictional demo data is managed by `lib/seed.ts`. The SQL test inserts its own fixture and rolls it back.
