# Security and privacy

Email/password login and optional OAuth use Supabase Auth in live mode. Roles derive from profiles and community membership. Privileged operations run through restricted PostgreSQL RPCs invoked by the server after obtaining a verified Auth user. The browser receives its publishable key. Secrets stay in server environment variables.

API mutations validate origin and JSON schemas. PostgreSQL rate limits apply to live writes and AI routes. Rate counters and private presence are expired by maintenance. Text is rendered as text in the UI. The application sets content security, framing, MIME, referrer and permissions headers.

Responders can opt in to availability separately from location sharing. Approximate presence rounds to 0.01 degrees, replaces the previous row, and expires after 30 minutes. Locations in map payloads are public-place coordinates. Matching factors and precise home or personal locations are outside the response payload.

Photos are resized in the browser and checked for type, size, and file signatures on the server. Server-side re-encoding removes metadata and enforces a pixel limit. Live evidence is stored in a private bucket and authorized on each read. Gemini includes photo sensitivity and inconsistency signals when configured. Content reporting and human review are required for public pilots. Never photograph identifiable people or sensitive documents.

Independent server-side checks cover common privacy violations and emergencies. Gemini can flag additional unsafe intent. Models receive instructions to use only observations and application code validates citations before persisting an answer. Confidence uses application rules. Model and rule-based checks can miss unsafe content, so operating communities need a moderation process.

Settings include availability, clearing presence, notifying preferences, blocking, and account deletion. Administrative actions are recorded in the audit log. For immediate emergencies in India, use 112.
