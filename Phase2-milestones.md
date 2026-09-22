# Historical implementation milestones

Archived on 21 September 2026. This is a chronological development record, not the current API contract. See [current Phase 2 documentation](Phase2.md). Earlier statements are superseded by later changes.

# YuxinChat - Phase 2 Working Documentation

**Name:** Yuxin Wang
**Student Number:** s5415967
**Workshop:** Wednesday 3:00 PM
**Repository:** https://github.com/yuki-wang829/3813ICT-Assignment
**Status:** MongoDB and text-chat milestone, 11 September 2026. NOT a completed Phase 2 submission.

See [MongoDB implementation, limitations and demo](docs/Phase2-MongoDB.md) and [current setup](README.md).

## Sources and scope

Assignment-2026.pdf and the Canvas Phase 2 rubric require Angular 20+, Express, Node.js, MongoDB using the official Node.js driver (no Mongoose), Socket.IO, persistent text/image communication, automated tests and complete documentation. The client briefing and subsequent clarification announcements must still be reconciled before the final requirements are frozen. See [the implementation and completion guide](docs/修改说明与完成计划.md).

## Implemented baseline

Self-registration always creates Standard Users. Standard Users must request group membership; an authorized administrator approves or rejects the request before membership changes. Administrators manage existing users. Groups display their child channels; links select the correct parent group in the channel form. Server-side sessions, role checks and parent membership checks protect mutations. Angular route guards verify identity with the server. Dashboard counts load live data. Runtime persistence now uses MongoDB; original JSON is an explicit one-time migration source.

## Current API

All `/api` endpoints except login and registration require `Authorization: Bearer <token>`. Errors use `{ "message": "..." }`; login failure also returns `success: false`. HTTP 400 means invalid input, 401 means unauthenticated, 403 means forbidden, 404 means missing resource, 409 means duplicate registration, duplicate membership requests or already-reviewed decisions. Database failures return 500 rather than falling back to JSON. Duplicate database keys return 409.

| Method | Endpoint | Input | Success | Permission |
|---|---|---|---|---|
| POST | /api/register | username, displayName, email, password, age | 201 safe user | Public; role forced to user |
| POST | /api/login | username, password | 200 success, token, user | Public |
| GET | /api/me | none | 200 safe current user | Authenticated |
| POST | /api/logout | empty object | 204 | Authenticated; invalidates current token |
| GET | /api/users | none | 200 safe users array | Authenticated directory (scope pending briefing) |
| POST | /api/users | none | 405; use registration | Super Admin; disabled legacy endpoint |
| PUT | /api/users/:id/role | role | 200 safe updated user | Super Admin; no primary/self role changes |
| DELETE | /api/users/:id | none | 200 message | Super Admin; no primary/self deletion |
| POST | /api/groups/:id/requests | empty object; identity from session | 201 pending request | Authenticated non-member |
| PUT | /api/groups/:id/requests/:username | action: approve/reject | 200 updated group | Super Admin or Group Admin belonging to group |
| GET | /api/groups | none | 200 groups array | Authenticated |
| POST | /api/groups | name, description | 201 group; creator included in members | Super Admin |
| PUT | /api/groups/:id/members | username, action: add/remove (add is administrator accounts only) | 200 group | Super Admin or Group Admin belonging to group |
| DELETE | /api/groups/:id | none | 200 message | Super Admin; General Community protected |
| GET | /api/channels | none | 200 channels array | Authenticated |
| POST | /api/channels | name, description, groupId | 201 channel | Administrator with parent-group access |
| PUT | /api/channels/:id/members | username, action: add/remove | 200 channel | Administrator with parent-group access |
| DELETE | /api/channels/:id | none | 200 message | Administrator with parent-group access; main general protected |

Safe user: `{id, username, displayName, email, role}`. Group: `{id, name, description, members: string[], joinRequests?: JoinRequest[]}`. JoinRequest stores username, status (pending/approved/rejected), requestedAt and optional reviewedBy/reviewedAt. Standard Users only receive their own requests in the group listing; reviewers receive the queue for their managed groups. Channel: `{id, name, description, groupId, members: string[]}`. A channel member must exist and belong to the parent group. Removing parent membership clears child memberships. Deletion of users/groups cleans dependent memberships/channels.

## Angular architecture

| Area | Implementation |
|---|---|
| Login | Credential submission, error/loading feedback, stores user/token |
| Register | Public registration, confirmation check, server feedback |
| Dashboard | Session summary and live API counts |
| Users | Directory, role updates, deletion |
| Groups | Group CRUD, application/review state, membership and embedded child-channel links |
| Channels | Channel CRUD and membership; parent selected from query parameter |
| core/auth.ts | Shared SessionUser interface, HTTP interceptor and server-verified route guard |
| app.config.ts | Registers router, HttpClient and interceptor |
| app.routes.ts | Public login/register; protected dashboard/users/groups/channels |

Domain interfaces currently remain local to existing components. In Phase 2, extract shared models and domain HTTP services rather than duplicating endpoints. Use a dedicated SocketService with connection lifecycle cleanup and signals for selected group/channel and message state.

## MongoDB design — implemented milestone

The official driver connects once at startup. Collections are users, groups, channels, sessions, counters and migrations. Numeric API IDs and immutable username membership references are preserved for frontend compatibility. Internal ObjectIds and normalized index fields are omitted from API responses. Users have unique usernameKey/email indexes; groups have a unique nameKey; channels have a unique groupId/nameKey compound index. Counters allocate monotonically increasing IDs atomically. Sessions store token hashes and an expiresAt TTL index; request-time expiry checks reject stale sessions before TTL deletion.

Migration validates all three JSON files and relationships before importing an empty database, hashes legacy passwords, preserves joinRequests and records completion. It never overwrites an existing populated database. Completed imports may be rerun safely; an interrupted import requires investigation and a fresh target. Stop the JSON API during import.

Group approval updates request state and membership in one atomic document update. Other cross-collection cascades are sequential in a single-process mutation queue, not database transactions; crash atomicity and multi-instance support remain limitations. See the milestone document.

## Socket.IO text chat — implemented milestone

See [full socket events, data, errors and demo](docs/Phase2-Sockets.md). Authenticated channel members can exchange persistent text messages, load history pages and rejoin after reconnecting. Messages are stored before broadcast; unique client identifiers deduplicate retries. Recipient permissions are checked against MongoDB. Angular uses a lazy Chat page and a component-scoped ChatService with signals and cleanup.

## Tests and evidence

Run from `server`: `npm ci && npm test`. Run from `client`: `npm ci`, `npm test -- --watch=false`, and `npm run build`.

| Test | Tool | Coverage |
|---|---|---|
| API authentication | Node test runner + real HTTP | anonymous requests, invalid login |
| Registration | Node test runner | forced user role, hashes, duplicates, malformed fields |
| Authorization | Node test runner | standard-user mutations, unrelated-group administration |
| Parent/child integrity | Node test runner | missing group, missing user, non-group member, cascades |
| Role/logout | Node test runner | protected role, revoked session |
| Registration component | Angular/Vitest/HttpTestingController | confirmation mismatch, no role in request, password clearing, server errors |
| Existing component smoke tests | Angular/Vitest | creation; required providers supplied; stale starter-title assertion corrected |
| Browser walkthrough | Interactive browser | registration, login, parent-selected creation, child displayed under group |

MongoDB milestone: 13 backend test cases passed using an isolated real database; baseline 15 Angular test cases passed; production build passed. Browser walkthrough is a manual/agent-assisted check, **not an automated E2E test suite**. Socket.IO, image and browser E2E tests still need implementation before final submission. Do not claim full rubric testing from these baseline results.

## Design documents — pending

Preserve the current visual language and document these updated flows: login -> registration -> login; group directory -> parent-selected channel creation -> group with child channels. Provide desktop and mobile storyboards, then extend with actual chat/history/upload/error states. The original phase1.md references missing storyboard assets; those references are not evidence of delivered images.

## Shared styles

The global styles.css imports styles/theme.css (tokens and controls), styles/workspace.css (all authenticated layouts) and styles/auth.css (authentication layout). Page CSS files no longer duplicate shared controls. Join requests persist in the MongoDB group document, with request identity and review permission checked server-side; the normal member-assignment endpoint cannot bypass approval for Standard Users. The migration preserves existing requests.

## Specification correction 1 — single Super Administrator (20 September 2026)

Project Update 2 requires exactly one Super Administrator. Public registration still forces
Standard User. The role endpoint no longer accepts promotion to Super Administrator, and
existing Super Administrators cannot be deleted or demoted through the API. Protection
uses the stored role rather than the username. The user-management selector offers no
Super Administrator promotion.

A MongoDB partial unique index on `users.role` permits at most one Super Administrator.
The JSON migration requires exactly one before inserting any records. Together with API
protection this preserves the singleton for supported application operations; direct
out-of-band database deletion is outside that guarantee. Existing duplicate administrators
cause index creation/startup to fail rather than silently changing users. An empty database
still needs the documented initial migration. Restart the backend to apply the index.

Validation: 20 backend tests and 20 frontend tests pass; production build passes. New
regressions reject a second administrator at HTTP/database boundaries and reject zero or
multiple administrators in migration before writes. Group-scoped administrators and the
remaining requirements in [the audit](docs/Phase2-audit-2026-09-20.md) are still pending.

## Specification correction 2 — group-scoped administrators (20 September 2026)

Groups now have an explicit `admins: string[]` field. Group-management authority reads this
field instead of the legacy global Group Admin role. Assigned administrators can promote
members or demote administrators; at least one must remain. Administrator membership removal
and account deletion require prior replacement/demotion. Global role editing is disabled.
The new `PUT /api/groups/:id/admins` contract, startup migration policy, UI, verification and
remaining transitional Super Admin behaviour are documented in
[Group administrators](docs/Phase2-Group-Administrators.md). This section supersedes the older
role-edit and member-implies-administrator descriptions above. Latest verification: 22 backend
and 22 frontend tests pass; production build passes. Request-based creation/deletion is next.

## Specification correction 3 — resource requests (20 September 2026)

Protected `/requests` now supports group creation, group deletion and channel proposals, each
with server-controlled identity, current-role review checks, rejection reasons and persistent
history. Direct group/channel creation and group deletion are disabled. A group creation approval
assigns the requester as its first administrator. Full contracts, diagrams, recovery limitations
and evidence are in [Resource requests](docs/Phase2-Requests.md) and its linked pre-implementation
design. This supersedes older direct creation/deletion API rows above. Latest verification:
29 backend tests, 26 frontend tests and production build pass; a real browser walkthrough verified
pending submission through approval and new-group display. Group age/colour fields are stored,
but enforcement/theme inheritance and remaining specification gaps are not yet completed.


## Age and inherited channel access — 20 September 2026

Registration requires a self-reported whole-number age (0–120). Users can update their own age,
and assigned group administrators can change the minimum age. Joining, approval and chat access
check current eligibility; increasing the threshold removes ineligible members while retaining
at least one eligible administrator. Every eligible group member has access to every child channel;
separate channel member editing is disabled. These rules supersede earlier channel-membership
statements and API rows. See [contracts, verification and limitations](docs/Phase2-Age-and-Channel-Access.md).
Latest verification: 33 backend tests, 27 frontend tests and production build passed.
Theme inheritance, images, moderation and the remaining audit items are still pending.


## Membership request history — 20 September 2026

Reapplying appends a new record instead of replacing earlier decisions. Groups displays a
collapsible history with status, submission/review time, reviewer and rejection reason. A rejection
requires a trimmed reason of 1–500 characters. New records have a random requestId; the client
includes it when reviewing, and a mismatched ID returns 409. Legacy requests without IDs remain
reviewable; API callers omitting the optional ID act on the latest pending application.
Only the applicant and authorized reviewers can see their relevant history through GET /api/groups.
Approval state and membership remain an atomic single-document update. Older overwritten records
cannot be recovered; histories remain embedded in groups and are removed with group/account cleanup,
so this is not an independent permanent audit log. Pagination and retention limits remain future work.
Verification: 34 backend tests, 28 frontend tests and production build passed. Added checks cover
required rejection reasons, preserved history, privacy, stale review IDs and latest-request display.
No new browser walkthrough is claimed for this milestone.


## Moderation milestone — 20 September 2026

[Reports and permanent bans](docs/Phase2-Moderation.md) documents group/system reports, independent
approval, administrator protection, permanent email bans and recoverable cleanup. It supersedes
earlier direct user deletion and member-removal API rows. These legacy operations now return 403.
Latest validation: 39 backend tests, 29 frontend tests and production build passed. A dedicated
filterable audit-log page and other final rubric items remain outstanding.


## Super Administrator audit log — 20 September 2026

The [audit-log page and API](docs/Phase2-Audit-Log.md) now support operation-type and UTC date
filters, newest-first ordering and paginated history, with server and route authorization. Records
cover the documented successful account and administration operations from this release onward.
42 backend tests, 31 frontend tests and production build passed. See the linked document for
logging coverage and non-transactional persistence limits. Images, profile privacy, group themes,
online roster and final end-to-end evidence remain outstanding.


## Private profile milestone — 20 September 2026

[Profile editing and privacy](docs/Phase2-Profile.md) implements editable username/display name/password,
owner-only email/age, a minimal identity directory, username reference updates and interrupted-rename
recovery. This supersedes the earlier email-bearing directory contract. Own age editing is also
available on My profile. Latest validation: 46 backend tests, 33 frontend tests, production build passed.
Avatar and chat images, group theme inheritance, online roster and final browser evidence remain pending.


## Image milestone — 20 September 2026

[Avatars and image chat](docs/Phase2-Images.md) now implement authenticated image uploads, MongoDB
binary persistence, validated Socket.IO image messages and avatar display. Latest verification:
48 backend tests, 36 frontend tests and production build passed, with a desktop browser display check
using images uploaded through the real API. Native browser upload E2E remains unverified. Group themes,
online roster and the remaining final audit/demonstration work are still pending.


## Group details and online presence — 20 September 2026

[Group details, themes and presence](docs/Phase2-Group-Details-and-Presence.md) adds assigned-admin
editing, parent-derived channel colours and an account-deduplicated live online roster with
administrator badges. This supersedes the outstanding theme/roster items in earlier milestones.
50 backend tests, 38 frontend tests and a production build passed. Dedicated browser walkthrough,
final rubric reconciliation and demonstration evidence remain outstanding.


## Desktop browser acceptance — 20 September 2026

[Observed browser walkthrough](docs/Phase2-Browser-Acceptance.md) verifies self-registration,
request/approval membership, group theme editing, chat persistence, online administrator display
and denied access to another group's channel. The access-error recovery wording was improved and
rechecked. The production build passed without budget warnings. Native image upload, independent
multi-browser flows, mobile/accessibility checks and final submission documentation remain pending.

## Repeatable image and responsive chat E2E — 20 September 2026

[Browser E2E runner and screenshots](docs/Phase2-Browser-E2E.md) adds real two-account browser
verification for avatar/image upload, live delivery, persisted history, validation recovery and
390-pixel chat layouts. 11 scenario checks passed, plus 38 frontend unit tests and the production
build. Default avatar initials now use a consistent circular appearance. See the linked document
for reproducible commands, isolation/cleanup and remaining acceptance limits.

## Group member layout repair — 21 September 2026

Separated member identity, administrator badge and action controls so buttons cannot overflow adjacent group cards. Limited desktop groups to two columns, with one column on narrower screens; report links now use the shared outlined button style. Production build and all 14 browser scenarios passed, including card containment and page overflow assertions at 1512, 1100 and 390 pixels.

## Report review routing clarification — 21 September 2026

Reproduced the live Super Admin empty review queue: General Community had not assigned that account as an administrator. Group-ban approval remains scoped to independent assigned group administrators; system-ban reports go to Super Admin. Added explicit form, pending-report and queue explanations, and labelled the submitting account. Added an isolated HTTP regression for group-admin submission, hidden unassigned Super Admin queue, rejected direct approval, visibility after assignment, no self-review, permanent rejoin denial and retained account. Backend suite: 55 passing tests; production build passed.

## Browser creation approvals — 22 September 2026

Added real browser form coverage for group proposals submitted by Group Admin and approved by Super Admin, and channel proposals submitted by a member and approved by an independent assigned group administrator. Assertions check pending resources do not exist, no self-approval is exposed, approved groups appear with their requester as administrator, and approved channels belong to the expected group and permit chat entry. All 16 browser scenarios passed against a fresh disposable database; no application changes were needed.

## Browser group deletion approval — 22 September 2026

Added a browser deletion request for the previously approved disposable group, with a child channel fixture. Verified resources remain while pending, Super Admin approval removes the group and child channels, the requester retains approved decision history, and visiting the old chat URL displays an alert with a disabled composer and no messages. All 17 browser scenarios passed. The existing disabled-composer behavior is intentional; no application change was needed. Historical message storage is not claimed to be purged by this test.

## Browser system ban and audit acceptance — 22 September 2026

Registered a disposable account through the browser, submitted a system report as Group Admin and approved it as Super Admin in an isolated test database. Verified the active session loses access, login fails, the banned email cannot register with a new username, and the system ban directory retains the deleted identity. Verified request.decision filtering renders the correct system-ban subject, approving actor and approved action, and Group Admin cannot open the audit page. All 19 browser checks passed. Filter assertions explicitly wait for the HTTP response and rendered filtered rows; no application changes were needed.
