# Super Administrator audit log — 20 September 2026

Specification Updates No 2 requires an audit-log page filterable by type in date order.

## Usage

Sign in as Super Admin, open Dashboard → Audit log (also linked from Requests). Select an operation type and optional UTC dates, then Apply filters / Refresh. Results are newest first; Load older records retrieves the next page. The end date includes the whole UTC day. Draft filter edits do not change pagination until applied.

Both the Angular route and GET /api/audit enforce Super Admin access; other authenticated roles receive 403. No public create, edit or delete audit endpoint exists.

## Recorded operations

Successful registration, login, own age edits, group age-limit changes, membership requests and decisions, administrator membership additions, group administrator promotion/demotion, channel deletion, resource/report submissions and their decisions are recorded. Request entries include request type and resulting status, so group creation/deletion, channel creation, group bans and system bans can be identified.

Entries contain server-selected type, timestamp, authenticated actor, resource identifier, applicable subject/action/request type and HTTP status. Passwords, tokens, email addresses, self-reported ages, report text and entire request bodies are not copied. Actor identity for registration/login comes from the successful server response, not a submitted audit field. Records remain when domain resources are deleted.

## Storage and API

Collection: auditLogs. Indexes: occurredAt descending + _id descending; type + occurredAt descending + _id descending. Server timestamps and _id provide stable ordering, including equal timestamps.

GET /api/audit accepts optional type, from/to (valid YYYY-MM-DD UTC), and an opaque before cursor. It returns items, allowed types and nextCursor, at most 30 records per page. Invalid types/dates/cursors return 400; reversed date bounds are rejected. Cursor pagination retains active filters. UI failures show an error and permit retry.

## Evidence and limitations

42 backend tests and 31 frontend tests pass, as does the production build. New tests cover authorization, credential omission, rejection of forged actor metadata, failed-operation exclusion, type/date filtering, equal-time pagination, resource deletion/restart persistence and frontend filter/error behavior. No browser walkthrough is claimed for this milestone.

Logging starts with this release: existing histories are not backfilled or assigned invented timestamps. This log intentionally covers the successful HTTP operations listed above, not every failed attempt, logout, socket message or external database edit. MongoDB storage persists across restarts but is not a cryptographically tamper-proof archive.

The audit insert is awaited before the successful HTTP response. Domain writes and audit insertion are separate operations, not a cross-collection transaction: a crash between them can leave an audit gap, and audit-write failure can return 500 after the domain action already succeeded. Check current state before retrying in that case. This limitation must not be represented as transactionally complete auditing.
