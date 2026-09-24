# Automated test inventory

Final rerun on 24 September 2026 (application baseline bda1616): 55 backend tests, 42 frontend tests and 19 browser scenario checks. Browser directory checks use explicit historical fixtures; HTTP tests verify actual approvals.

## Backend

| Source | Test / scenario |
|---|---|
| [api.test.js](../server/test/api.test.js) | anonymous and invalid logins are rejected |
| [api.test.js](../server/test/api.test.js) | self-registration forces user role and hashes password, then permits login |
| [api.test.js](../server/test/api.test.js) | standard user cannot mutate groups, channels or roles |
| [api.test.js](../server/test/api.test.js) | group administrators cannot manage unrelated groups |
| [api.test.js](../server/test/api.test.js) | channel requires existing parent; membership requires parent membership; removal cascades |
| [api.test.js](../server/test/api.test.js) | role updates are protected and logout invalidates the token |
| [api.test.js](../server/test/api.test.js) | request stays pending and private until an authorized administrator approves it |
| [api.test.js](../server/test/api.test.js) | rejection does not add membership, supports resubmission and related Group Admin approval |
| [api.test.js](../server/test/api.test.js) | pending requests survive a server restart and can be reviewed afterwards |
| [api.test.js](../server/test/api.test.js) | unique indexes reject concurrent registrations and hide internal fields |
| [api.test.js](../server/test/api.test.js) | expired sessions fail before TTL cleanup; stored tokens are hashes |
| [api.test.js](../server/test/api.test.js) | migration is repeatable without overwriting existing data and hashes fixtures |
| [api.test.js](../server/test/api.test.js) | approved system bans remove memberships and sessions, retain history and never reuse IDs |
| [api.test.js](../server/test/api.test.js) | a second Super Admin is rejected and protection does not depend on username |
| [api.test.js](../server/test/api.test.js) | migration rejects zero or multiple Super Admins before importing data |
| [api.test.js](../server/test/api.test.js) | group administrators promote locally, transfer control and preserve the last administrator |
| [api.test.js](../server/test/api.test.js) | legacy assignments migrate once and invalid groups do not trigger partial migration |
| [api.test.js](../server/test/api.test.js) | ages are validated at registration, private in directories, and editable only for the session owner |
| [api.test.js](../server/test/api.test.js) | age limits remove ineligible members, protect eligible administrators and recheck pending applications |
| [api.test.js](../server/test/api.test.js) | membership rejection requires a reason, preserves history and rejects stale review IDs |
| [api.test.js](../server/test/api.test.js) | unassigned Super Admin cannot review membership, read private queues or delete channels |
| [api.test.js](../server/test/api.test.js) | legacy member assignment is blocked for every role and self-review is explicitly denied |
| [audit.test.js](../server/test/audit.test.js) | audit is Super Admin only and logs successful operations without credentials or forged actor |
| [audit.test.js](../server/test/audit.test.js) | audit preserves exact date ordering and keyset pagination within type and UTC date filters |
| [audit.test.js](../server/test/audit.test.js) | request submission and approval audit survives resource deletion and server restart |
| [chat.test.js](../server/test/chat.test.js) | socket rejects unauthenticated handshake and non-member history |
| [chat.test.js](../server/test/chat.test.js) | two users receive saved messages; sender identity cannot be forged |
| [chat.test.js](../server/test/chat.test.js) | retry is idempotent; changed payload conflicts; invalid text is rejected |
| [chat.test.js](../server/test/chat.test.js) | history paginates without overlap and remains after reconnection |
| [chat.test.js](../server/test/chat.test.js) | revocation blocks sending, history and future live deliveries |
| [chat.test.js](../server/test/chat.test.js) | group membership grants every channel; raising the age limit revokes active chat and history |
| [chat.test.js](../server/test/chat.test.js) | approved group and system reports revoke existing sockets and deny subsequent history |
| [group-details-presence.test.js](../server/test/group-details-presence.test.js) | only assigned administrators edit details and all child channels inherit the parent colour |
| [group-details-presence.test.js](../server/test/group-details-presence.test.js) | online roster deduplicates accounts, tracks last connection leaving and omits private data |
| [media.test.js](../server/test/media.test.js) | avatar upload decodes and persists an image and requires authentication |
| [media.test.js](../server/test/media.test.js) | image messages broadcast, persist, deduplicate and enforce channel and owner access |
| [moderation.test.js](../server/test/moderation.test.js) | reports need independent review; group bans are permanent and do not delete accounts |
| [moderation.test.js](../server/test/moderation.test.js) | system bans require Super Admin, block email reuse and revoke sessions while retaining reports |
| [moderation.test.js](../server/test/moderation.test.js) | reports validate reasons, protect administrators, and allow rejection with an explanation |
| [moderation.test.js](../server/test/moderation.test.js) | interrupted system-ban cleanup resumes from stored intent without restoring email eligibility |
| [moderation.test.js](../server/test/moderation.test.js) | ban directories authorize scope, retain deleted identities and omit private report data |
| [moderation.test.js](../server/test/moderation.test.js) | ban directory pages do not overlap and group records exclude unrelated bans |
| [profile.test.js](../server/test/profile.test.js) | private profile data is only returned to its owner and email/privilege edits are rejected |
| [profile.test.js](../server/test/profile.test.js) | renaming preserves memberships, administrator assignments, pending proposals and bans |
| [profile.test.js](../server/test/profile.test.js) | password changes revoke other sessions and keep current session; conflicts do not rename references |
| [profile.test.js](../server/test/profile.test.js) | interrupted renames block normal access, permit restart and resume without losing administrator identity |
| [requests.test.js](../server/test/requests.test.js) | creation is pending, server identifies requester, only Super Admin approves and requester owns the group |
| [requests.test.js](../server/test/requests.test.js) | rejection requires a reason; history survives resubmission; duplicates and direct bypasses fail |
| [requests.test.js](../server/test/requests.test.js) | channel proposals require membership and a different assigned reviewer; stale membership blocks approval |
| [requests.test.js](../server/test/requests.test.js) | review queues are private and use current assignments |
| [requests.test.js](../server/test/requests.test.js) | deletion requires a group administrator request; approval deletes children and preserves the decision |
| [requests.test.js](../server/test/requests.test.js) | interrupted approvals resume without duplicate resources and recover deletion cleanup |
| [requests.test.js](../server/test/requests.test.js) | creation validates full proposal details and paginates history without overlap |
| [requests.test.js](../server/test/requests.test.js) | group proposals cannot exceed requester age and approval rechecks changed ages |
| [moderation.test.js](../server/test/moderation.test.js) | group-admin reports reach Super Admin only after group assignment, never the reporter queue |

Declarations found: **55**.

## Angular

| Source | Test / scenario |
|---|---|
| [app.spec.ts](../client/src/app/app.spec.ts) | should create the app |
| [app.spec.ts](../client/src/app/app.spec.ts) | should render title |
| [ban-list.spec.ts](../client/src/app/core/ban-list.spec.ts) | loads system bans and appends the next cursor page without duplicate requests |
| [ban-list.spec.ts](../client/src/app/core/ban-list.spec.ts) | uses the assigned group endpoint and clears records on access denial |
| [ban-list.spec.ts](../client/src/app/core/ban-list.spec.ts) | cancels stale scope requests and resets the cursor |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | loads history and merges duplicate live events by saved message ID |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | reuses the client identifier after timeout, allowing a safe retry |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | clears messages when access ends and cleans up listeners |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | keeps previous history when loading an earlier page fails |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | clears previous channel history and ignores a late join response |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | sends image-only messages and includes the image in retry identity |
| [chat.spec.ts](../client/src/app/core/chat.spec.ts) | applies current-channel roster and theme updates, ignores other channels and clears on disconnect |
| [media-image.spec.ts](../client/src/app/core/media-image.spec.ts) | fetches a blob without credentials in the URL and releases it when removed |
| [media-image.spec.ts](../client/src/app/core/media-image.spec.ts) | rejects unsupported or oversized uploads before sending |
| [audit.spec.ts](../client/src/app/pages/audit/audit.spec.ts) | applies filters and paginates the applied filter even while the draft changes |
| [audit.spec.ts](../client/src/app/pages/audit/audit.spec.ts) | clears stale results when applying filters and displays authorization failures |
| [channels.spec.ts](../client/src/app/pages/channels/channels.spec.ts) | should create |
| [dashboard.spec.ts](../client/src/app/pages/dashboard/dashboard.spec.ts) | should create |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | should create |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | sends a self request, prevents double-clicks, and keeps membership unchanged |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | ordinary users cannot send administrator decisions |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | unassigned Super Admin and self-review never send a membership decision |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | approval replaces group membership with the server result |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | shows a stale-decision error and re-enables controls |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | uses group assignments instead of the legacy account role |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | restores administrator controls after a rejected change |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | requires a rejection reason before submitting and preserves the latest request view |
| [groups.spec.ts](../client/src/app/pages/groups/groups.spec.ts) | edits group details through the assigned administrator endpoint and retains draft on conflict |
| [login.spec.ts](../client/src/app/pages/login/login.spec.ts) | should create |
| [profile.spec.ts](../client/src/app/pages/profile/profile.spec.ts) | blocks password mismatch and sends only editable fields and confirmation credential |
| [profile.spec.ts](../client/src/app/pages/profile/profile.spec.ts) | shows server rejection without changing the saved identity |
| [register.spec.ts](../client/src/app/pages/register/register.spec.ts) | rejects mismatched confirmation without a request |
| [register.spec.ts](../client/src/app/pages/register/register.spec.ts) | registers without role and clears password after success |
| [register.spec.ts](../client/src/app/pages/register/register.spec.ts) | displays server duplicate-account feedback |
| [register.spec.ts](../client/src/app/pages/register/register.spec.ts) | requires a whole-number age before submitting |
| [requests.spec.ts](../client/src/app/pages/requests/requests.spec.ts) | submits once and does not mark a pending proposal approved locally |
| [requests.spec.ts](../client/src/app/pages/requests/requests.spec.ts) | keeps input and enables retry on failure |
| [requests.spec.ts](../client/src/app/pages/requests/requests.spec.ts) | requires a reason before rejection and keeps it if review fails |
| [requests.spec.ts](../client/src/app/pages/requests/requests.spec.ts) | loads older history using its own cursor without losing current requests |
| [requests.spec.ts](../client/src/app/pages/requests/requests.spec.ts) | submits a report without choosing an outcome and keeps failed report details |
| [users.spec.ts](../client/src/app/pages/users/users.spec.ts) | should create |
| [navbar.spec.ts](../client/src/app/shared/navbar/navbar.spec.ts) | should create |

Declarations found: **42**.

## Browser scenarios

| Source | Test / scenario |
|---|---|
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Two independent accounts log in through browser forms |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Browser file input uploads avatar and it survives reload |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Two independent browser sessions appear in live roster |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Image with caption and sender avatar arrives live in second browser and saves once |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Receiver reload restores image history |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Unsupported file displays a useful validation error |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Valid re-selection clears upload error and an unsent attachment can be removed |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Realtime text delivery works in reverse direction |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | 390px layout fits composer, supports Enter send and switches channels without leaking history |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Composer remains visible at 390 × 550 reduced viewport height |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Group administrator actions remain inside cards at desktop, tablet and mobile widths |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Assigned administrator can expand the group ban directory |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Super Admin system directory renders a completed ban without a live account |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Group proposal stays pending until Super Admin approval and appears with requester as administrator |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Channel proposal requires independent group admin approval and creates accessible chat under its parent |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Group deletion waits for approval, removes child channels, retains decision history and denies old chat URL |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | System ban revokes the live session, rejects login and email reuse, and preserves the banned identity |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | Audit filter shows the system-ban approval with correct actor and blocks Group Admin access |
| [chat-browser.mjs](../server/e2e/chat-browser.mjs) | No uncaught browser runtime exceptions |

Declarations found: **19**.
