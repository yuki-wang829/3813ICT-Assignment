# YuxinChat — Phase 2 implementation documentation

**Name:** Yuxin Wang
**Student number:** s5415967
**Workshop:** Wednesday 3:00 PM
**Repository:** https://github.com/yuki-wang829/3813ICT-Assignment
**Delivery branch under development:** `phase2/mongodb`
**Reviewed:** 21 September 2026; code baseline `89fa579`
**Status:** Implementation and verification documentation; final requirements reconciliation and submission packaging remain open. Identity/workshop details above are retained from the existing project document and should be checked before submission.

## 1. Overview and specification sources

YuxinChat is a MEAN chat application with Angular 22, Express 5, Node.js, the official MongoDB
Node.js driver (no Mongoose) and Socket.IO. Users register, request group membership and chat in
all channels of an eligible group. Assigned group administrators manage their groups; the single
Super Administrator handles system-level requests and audit review.

The assignment PDF requires a functioning application, requirements, API documentation, Angular
architecture, design materials, test methodology and automated-test inventory. The recorded client
briefing and course updates also define requirements. [The historical audit](docs/Phase2-audit-2026-09-20.md)
records the rubric and announcements previously inspected. This documentation pass compared source
code and existing source records; it did not rewatch the client meeting or independently re-read
live Canvas. It must not be treated as a declaration of complete specification compliance.

## 2. Requirements and evidence

| Requirement | Current implementation/evidence | Qualification |
|---|---|---|
| MEAN with official MongoDB driver | server/src/database.js; migration and real-database tests | Local MongoDB must run; no JSON runtime fallback |
| Self-registration and login | Register/Login pages, hashed passwords, eight-hour sessions | Age is self-reported; demo credentials are fixtures |
| One Super Admin | Partial unique index, validated import, API promotion disabled | Direct out-of-band database changes are not protected |
| Group-scoped administrators | groups.admins, promote/demote, last-admin protection | Explicit group assignment required, including Super Admin |
| Approval before Standard User joins group | Embedded joinRequests with history/reason; browser walkthrough | Direct assignment disabled; self-review denied |
| Group/channel proposals and group deletion | /requests workflows and independent approval | Generic and membership requests cannot be self-approved |
| Inherited channel access and age rules | Parent membership/ban/age rechecked on server and sockets | No independent channel membership editing |
| Editable group/channel details and group colour | Assigned-admin endpoints; inherited channel accent | Directory reload may be needed; active chat metadata updates with roster |
| Persistent realtime text and images | Mongo messages/media, Socket.IO, two-context E2E | Single-process implementation; no distributed presence |
| Avatars | Validated upload, protected blob fetch, shared image component | Old/unsent image garbage collection not implemented |
| Online list and administrator indicators | Account-deduplicated roster and chat badges | Browser and socket tests; historical names stay historical |
| Private editable profile | Owner-only email/age; username/password edits and recovery | Email fixed; old usernames reserved |
| Reports and permanent bans | Independent reviews, group ban list, banned-email collection | Target administrators need replacement/demotion first |
| Filterable audit records | Super Admin page, type/date filters and pagination | Successful allowlisted operations, not every possible event |
| Responsive and consistent interface | Shared style tokens, bubble chat, 390px browser evidence | Physical devices, full keyboard audit and large datasets remain |
| Automated testing | 54 backend, 42 frontend, 13 browser scenario checks | Different verification runs; not a claim all were rerun today |
| Documentation and submission | Current contract, architecture, test inventory, design evidence | Final PDF/raw Markdown package and Canvas receipt remain |

## 3. Architecture

```mermaid
flowchart LR
  UI[Angular pages and forms] --> HTTP[HttpClient + auth interceptor]
  UI --> CHAT[Component-scoped ChatService]
  HTTP --> API[Express routes and authorization]
  CHAT <-->|Socket.IO| SOCKET[Identity + channel access + delivery]
  API --> DB[(MongoDB official driver)]
  SOCKET --> DB
  API -->|revalidate after mutations| SOCKET
  MEDIA[MediaImage blob renderer] --> HTTP
```

| Route/module | Responsibility |
|---|---|
| /login | Credentials, session token storage and errors |
| /register | Own-account creation; password confirmation and age validation |
| /dashboard | Identity summary, directory counts and navigation |
| /users | Super Admin route; current identity and completed system-ban directories, no direct deletion |
| /groups | Directory, join applications/history, admin assignments, details and age rules |
| /channels | Parent-group presentation, channel editing/deletion, links to proposals/chat |
| /requests (lazy) | Resource/report submission, own history and eligible review queue |
| /profile (lazy) | Own profile/password/age edits and avatar upload |
| /audit (lazy) | Super Admin audit filters and keyset pagination |
| /chat/:id (lazy) | Conversation navigation, drafts, upload preview, history, responsive composer |
| core/auth.ts | SessionUser, API-only bearer interceptor, /me-backed navigation guard |
| core/chat.ts | Socket lifecycle, signals, ack timeout, message-ID merge, retry IDs, online state |
| core/ban-list.ts | Shared paginated group/system ban directory with scope cancellation |
| core/media-image.ts | Authenticated image blobs, object-URL cleanup, shared avatar fallback, file validation |
| app.config.ts / app.routes.ts | HttpClient/interceptor, route composition and route-level permissions |
| styles/theme.css, workspace.css, auth.css | Common tokens, controls, shells, authentication layout |

Domain interfaces remain local to several components; there is no separate full domain-service
layer. HTTP routes are called through HttpClient. ChatService is scoped to its component and closes
sockets/listeners on destroy. Signals hold chat state; per-channel maps retain drafts/attachments
while the component remains mounted. Router guards improve UX but server authorization is decisive.
Tokens are in localStorage in this assignment; this is not an HttpOnly-cookie authentication design.

## 4. Data model and persistence

| Collection | Important fields and relationships |
|---|---|
| users | Numeric id; username/usernameKey, displayName, email, scrypt password, role, optional age/avatarId/pendingRename |
| groups | Numeric id, name/nameKey, description, minimumAge, themeColor; username arrays members/admins/bannedUsers; embedded joinRequests |
| channels | Numeric id, groupId, name/nameKey, description; legacy stored members not authoritative |
| sessions | SHA-256 token hash as _id, userId, expiresAt |
| messages | ObjectId, channelId, senderId, clientId, historical username/displayName, text, imageId, avatarId, isGroupAdmin, createdAt |
| media | ObjectId, ownerId, kind avatar/chat, optional channelId, WebP binary data/mime, createdAt |
| requests | ObjectId, type, requester, details, optional groupId/targetId, status, review metadata, recovery intent/resultId |
| auditLogs | ObjectId, type, actor, occurredAt, resource, optional subject/action/requestType, httpStatus |
| bannedEmails | Lowercase email as _id, requestId, createdAt; prevents banned account recreation |
| reservedUsernames | Lowercase handle as _id, owning userId; protects old identity names |
| counters | Atomic numeric sequence per entity; deleted IDs are not reused |
| migrations | Import and compatibility migration markers |

Unique indexes cover numeric entity IDs, usernameKey/email, group nameKey, channel groupId/nameKey,
the Super Admin role (partial), active request keys (sparse) and senderId/clientId. Message history
has channelId/_id ordering; requests and audit have pagination/filter indexes; sessions have a TTL
index. Collections also retain MongoDB's unique _id indexes.

JSON files under server/data are import fixtures, not live persistence. Migration validates an empty
target before importing and hashes passwords. A completed migration is repeatable without resetting
data. An incomplete import requires investigation rather than overwriting live data. Group-admin
compatibility migration runs at connection startup.

HTTP mutations are serialized in one process. Membership decision and member addition share an
atomic group-document update. Multi-collection changes are not transactions: requests store stable
processing intent, bans enforce denial before cleanup, and interrupted renames fail closed with
profile recovery. These recovery paths reduce specific failure risks but do not provide general
crash atomicity or multi-server coordination. Auditing also has a mutation/insert gap.

## 5. API and Socket.IO documentation

[Current REST and Socket.IO contract](docs/Phase2-API.md) lists every declared supported route,
legacy disabled route, inputs, success shapes, permissions, errors, pagination, image encoding,
Socket.IO commands/events, retry semantics and limits. It supersedes earlier milestone API tables.
Detailed implementation notes remain available for [requests](docs/Phase2-Requests.md),
[moderation](docs/Phase2-Moderation.md), [profile](docs/Phase2-Profile.md),
[images](docs/Phase2-Images.md), [audit](docs/Phase2-Audit-Log.md),
and [group themes/presence](docs/Phase2-Group-Details-and-Presence.md).

## 6. Design materials

The original Phase 1 storyboards exist: [login](docs/storyboards/login.png),
[dashboard](docs/storyboards/dashboard.png), [users](docs/storyboards/users.png),
[groups](docs/storyboards/groups.png), [channels](docs/storyboards/channel.png).
They are historical designs, not all current screens. Previous claims that those assets were missing
were incorrect. Current [desktop](docs/verification/desktop-chat.png) and
[mobile](docs/verification/mobile-chat.png) screenshots are implementation evidence, not pre-code designs.

```mermaid
flowchart TD
  Register[Register with age] --> Login[Sign in]
  Login --> Groups[Browse groups]
  Groups --> Apply[Request membership]
  Apply --> Pending[Await review]
  Pending --> Reject[Rejected with reason and history]
  Reject --> Apply
  Pending --> Approve[Admin approves eligible applicant]
  Approve --> Channels[All parent-group channels available]
  Channels --> Chat[Chat: history / online list / images]
  Chat --> Revoked[Access revoked on lost eligibility or ban]
  Revoked --> Groups
```

This flow diagram is documented after implementation on 21 September; no earlier design history
is claimed. The [revised storyboards](docs/design/phase2-revised-storyboards.md) document requests, profile,
audit, bans and error states with explicit desktop/narrow-screen behavior, dated 21 September.

## 7. Tests, running and demonstration

See [complete source-level test inventory](docs/Phase2-Test-Inventory.md) and
[repeatable browser E2E](docs/Phase2-Browser-E2E.md). Backend tests use Node's runner, real MongoDB,
HTTP and Socket.IO with isolated databases. Angular tests use Vitest and HttpTestingController.
Browser E2E runs two independent Playwright contexts against real services and an isolated database.
Its 13 checks are assertions in one runner, not 11 separately isolated tests.

Follow [README setup](README.md). Keep MongoDB, API and Angular running. The frontend expects
localhost:3000 and runs on 4200. Do not start duplicate services on occupied ports. Never overwrite
an existing database merely to reproduce demo fixtures.

```sh
npm --prefix server test
npm --prefix client test -- --watch=false
npm --prefix client run build
# With Google Chrome installed:
BROWSER_CHANNEL=chrome npm --prefix server run test:e2e
```

A useful demonstration sequence: register → request membership → switch to assigned admin and
approve → return as member → open chat in two independent sessions → upload avatar/image and send
text → reload history → demonstrate an unauthorized channel → explain the server checks. Follow
with generic request approval/rejection, profile privacy and Super Admin audit filters. Understand
how stable IDs, authorization, Mongo indexes, retry IDs and cleanup work; test results do not
replace the required Week 12 interview.

## 8. Git and delivery

Development uses meaningful incremental commits on `phase2/mongodb`. Recent examples:
`988bace` image support, `154e6b5` group editing/presence, `4781e32` browser membership verification,
`89fa579` image/mobile E2E. [Historical milestones](Phase2-milestones.md) preserve development notes
without mixing superseded contracts into this current reference. Do not fabricate earlier design
or commit dates. The default main branch may still be an older version; final delivery must clearly
identify the intended branch/commit and confirm marker access.

## 9. Remaining work and honest limits

- Reconcile the full recorded client briefing and final announcements. The 21 September
  [authority correction](docs/Phase2-Authority-Correction.md) resolves the earlier direct-assignment,
  membership self-review and unassigned Super Admin group-operation exceptions.
- [Permanent ban directories](docs/Phase2-Ban-Directories.md) now cover Update 4
  group/system views. System lists completed approvals; interrupted processing remains in Requests.
- Audit covers successful allowlisted domain operations, not every read/logout/chat event. Confirm
  whether that matches the intended meaning of all logs in the final specification.
- Complete broader keyboard/accessibility, physical-phone keyboard, large-data and browser
  revocation/reconnection testing. Directory reads and embedded join history are unpaginated.
- Unsent media, replaced avatars and deleted-channel messages/media lack physical garbage collection.
  Multi-collection writes are nontransactional; HTTP rate limiting is not implemented.
- Review the revised designs and generated review-draft PDF, then regenerate for final submission;
  confirm workshop/marker details and obtain actual Canvas submission receipt. No submission has
  been made by this documentation step. The recorded deadline is 2 October 2026, 17:00; aim to
  freeze and review before then. This document makes no prediction of marks.


## 10. Review package

[Demonstration and submission checklist](docs/Phase2-Demo-and-Submission.md) accompanies the
review PDF in output/pdf. The PDF combines this document, the current API contract, test inventory,
revised storyboards and demonstration notes, plus raw Phase2.md. It is a review draft, not a final
submission receipt. Regenerate after changes and check identity/workshop information.
