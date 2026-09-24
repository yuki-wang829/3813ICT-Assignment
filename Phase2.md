# YuxinChat - Phase 2 implementation documentation

**Name:** Yuxin Wang
**Student number:** s5415967
**Workshop:** Wednesday 3:00 PM
**Repository:** https://github.com/yuki-wang829/3813ICT-Assignment
**Submission branch:** `phase2/mongodb`
**Prepared:** 24 September 2026; application code baseline `bda1616`
**Status:** Final submission documentation. Name, student number and workshop confirmed by the author.

## 1. Overview and specification sources

YuxinChat is a MEAN chat application with Angular 22, Express 5, Node.js, the official MongoDB
Node.js driver (no Mongoose) and Socket.IO. Users register, request group membership and chat in
all channels of an eligible group. Assigned group administrators manage their groups; the single
Super Administrator handles system-level requests and audit review.

The assignment PDF requires a functioning application, requirements, API documentation, Angular
architecture, updated design materials, test methodology and an automated-test inventory. The
[Phase 2 Canvas assignment and rubric](https://lms.griffith.edu.au/courses/32897/assignments/145384)
were checked on 24 September 2026. The submission is one PDF with author identity, GitHub link and
a copy of raw Phase2.md; Markdown documentation is also maintained in the repository. The due date
shown is 2 October 2026 at 17:00, with a Week 12 workshop demonstration and code interview.
Course specification updates and the [requirements audit](docs/Phase2-audit-2026-09-20.md) inform
the implementation. Recorded meetings were not replayed during this final packaging pass.

This document describes the delivered behavior and its limits. The teacher demonstration reported
by the author on 23 September is informal feedback, not a mark or a substitute for submission.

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
| Automated testing | 55 backend, 42 frontend, 19 browser scenario checks | Verification results and methodology are recorded in section 7 |
| Documentation and submission | Current contract, architecture, test inventory, design evidence | PDF includes the raw Markdown appendix; upload and marker access remain author actions |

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

### 3.1 Frontend models and state

| Model / location | Representation and purpose |
|---|---|
| SessionUser / core/auth.ts | Current id, username, displayName, email, role, age and avatar; populated from authenticated API responses |
| ChatGroup / Groups and Channels | Group id, details, members, admins, bans and membership history; local view of server-owned permissions |
| JoinRequest / Groups | requestId, username, status, requestedAt and decision metadata; preserves pending and past decisions |
| ChatChannel / Channels | Numeric id and groupId plus name/description and inherited colour/members |
| ChatMessage / core/chat.ts | Persisted message id, clientId, channelId, sender identity, body/media and timestamp; deduplicated by saved id |
| OnlineMember / core/chat.ts | Public identity, avatar and group-admin flag; no private email/age |
| WorkflowRequest / Requests | Request type, resource/details, requester, state, result and review metadata |
| Page / Requests and Audit | items plus nullable nextCursor; append older records using the applied filter/scope |
| Entry / Audit; Ban / BanList | Read-only audit or historical banned-identity presentation, with scoped pagination |

App provides the router outlet. Shared Navbar presents the current identity; workspace navigation
links to authenticated pages. Angular standalone components import the form/router features they
use. Authentication reads /me before accepting protected navigation; authorization is repeated
on the server. MediaImage fetches protected blobs, exposes an avatar fallback and releases object
URLs; BanList cancels stale scope requests. These are reusable components, not independent servers.

### 3.2 Server organization

server.js connects the database and attaches HTTP/Socket.IO lifecycle handling. src/app.js builds
Express routes, validation and authentication. database.js defines collections/indexes; migration.js
validates fixture imports. passwords.js handles password hashing. requests.js and moderation.js
implement independent review and recovery; group-admins.js, group-details.js and age-rules.js
handle scoped group policies. chat.js authorizes socket actions and persists messages. media.js
validates image bytes; profile.js handles identity changes; audit.js and ban-directory.js expose
restricted historical views. Separating these responsibilities keeps authorization close to each
operation while sharing the database and session identity.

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
They are historical designs, not all current screens. Current [desktop](docs/verification/desktop-chat.png) and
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

Final verification on 24 September 2026 against application baseline bda1616:

| Layer | Tool and method | Final result |
|---|---|---|
| Backend | Node test runner; real MongoDB, HTTP and Socket.IO integration | 55 passed, 0 failed |
| Frontend | Angular/Vitest with jsdom, HttpTestingController and mocked socket events | 42 passed across 14 files |
| Production build | Angular optimized build, including lazy route chunks | Passed |
| Browser acceptance | Playwright with installed Chrome, real services and isolated database | 19 sequential scenario checks passed |

Tests check expected success, invalid input, denied scope, stale review, retry deduplication,
recovery and persistence, rather than relying only on component creation. Browser scenarios cover
multiple account sessions, image/text delivery, mobile layouts, resource approvals, bans and audit.
The inventory names every test/scenario. These results are not a numerical code-coverage claim.


See [complete source-level test inventory](docs/Phase2-Test-Inventory.md) and
[repeatable browser E2E](docs/Phase2-Browser-E2E.md). Backend tests use Node's runner, real MongoDB,
HTTP and Socket.IO with isolated databases. Angular tests use Vitest and HttpTestingController.
Browser E2E runs two independent Playwright contexts against real services and an isolated database.
Its 19 checks are sequential scenarios in one runner, not 19 separately isolated test cases.
The browser runner uses independent account contexts and disposable test databases; it does not
modify the demonstration database. The full inventory and final run evidence are included in the PDF.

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

A useful demonstration sequence: register -> request membership -> switch to assigned admin and
approve -> return as member -> open chat in two independent sessions -> upload avatar/image and send
text -> reload history -> demonstrate an unauthorized channel -> explain the server checks. Follow
with generic request approval/rejection, profile privacy and Super Admin audit filters. Understand
how stable IDs, authorization, Mongo indexes, retry IDs and cleanup work; test results do not
replace the required Week 12 interview.

## 8. Git and delivery

Development uses meaningful incremental commits on `phase2/mongodb`. Phase 1 work was isolated
on a correction branch before the MongoDB phase. Small feature and verification commits preserve
reviewable changes; git status/diff and relevant tests are checked before commit/push. The repository
retains original designs and a [milestone record](Phase2-milestones.md). Representative commits:

| Commit | Development increment |
|---|---|
| 988bace | Avatar and image messaging support |
| 154e6b5 | Group details and realtime presence |
| 817d230 | Group-scoped authority and independent membership review |
| 023e886 | Permanent ban directories |
| 5387f25 | Responsive group-card regression checks |
| 9664640 | Report review scope explanation and regression coverage |
| 22482a6 | Group/channel request browser acceptance |
| 36e9631 | Group deletion browser acceptance |
| bda1616 | System-ban and audit browser acceptance |

Use the [submission branch](https://github.com/yuki-wang829/3813ICT-Assignment/tree/phase2/mongodb),
not an older main checkout. The private repository must be shared with the marker. The final
packaging commit updates documentation without changing the application baseline identified above.

## 9. Technical limitations

- Group age is self-reported. Global role labels alone do not grant group administration; all
  assigned administrators, including Super Admin, follow group authority and independent review.
- Audit records cover successful allowlisted domain operations, not every read/logout/chat event.
- Directory reads and embedded membership history are unpaginated. Large-data load testing,
  physical-phone keyboard behavior and a complete keyboard/accessibility audit are not claimed.
- Unsent media, replaced avatars and deleted-channel messages/media lack physical garbage collection.
- Multi-collection writes are nontransactional; recovery paths cover selected interrupted operations.
  Presence, request serialization and revalidation assume a single server process.
- HTTP rate limiting is not implemented. Socket commands have bounded rate/payload limits.
- Tokens use localStorage rather than HttpOnly cookies. The supplied credentials are local demo
  fixtures; the application is not presented as a production-hardened public service.

## 10. Submission package and reproduction

The final PDF combines this document, the complete API/Socket.IO contract, the automated-test
inventory and revised responsive design storyboards. It includes implementation screenshots and
an appendix containing this exact raw Markdown source, with visual line wrapping only.

From the repository root, install dependencies with `npm --prefix server ci` and
`npm --prefix client ci`. Start MongoDB 8, import fixtures once with `npm --prefix server run migrate`,
then run `npm --prefix server start` and `npm --prefix client start -- --poll 1000` in separate terminals.
See README for environment variables and migration safeguards. Compass is optional database inspection
software; the application connects through the official MongoDB Node.js driver.

Submit the PDF to the Phase 2 Canvas assignment before the deadline, include the branch link,
and ensure the marker can access the private repository. Keep the Canvas receipt and attend the
Week 12 demonstration. This file is documentation, not confirmation of a Canvas upload.
