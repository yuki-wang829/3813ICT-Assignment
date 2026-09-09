# YuxinChat - Phase 2 Working Documentation

**Name:** Yuxin Wang  
**Student Number:** s5415967  
**Workshop:** Wednesday 3:00 PM  
**Repository:** https://github.com/yuki-wang829/3813ICT-Assignment  
**Status:** Development baseline, 9 September 2026. NOT a completed Phase 2 submission.

## Sources and scope

Assignment-2026.pdf and the Canvas Phase 2 rubric require Angular 20+, Express, Node.js, MongoDB using the official Node.js driver (no Mongoose), Socket.IO, persistent text/image communication, automated tests and complete documentation. The client briefing and subsequent clarification announcements must still be reconciled before the final requirements are frozen. See [the implementation and completion guide](docs/修改说明与完成计划.md).

## Implemented baseline

Self-registration always creates Standard Users. Standard Users must request group membership; an authorized administrator approves or rejects the request before membership changes. Administrators manage existing users. Groups display their child channels; links select the correct parent group in the channel form. Server-side sessions, role checks and parent membership checks protect mutations. Angular route guards verify identity with the server. Dashboard counts load live data. Persistence remains JSON in this baseline.

## Current API

All `/api` endpoints except login and registration require `Authorization: Bearer <token>`. Errors use `{ "message": "..." }`; login failure also returns `success: false`. HTTP 400 means invalid input, 401 means unauthenticated, 403 means forbidden, 404 means missing resource, 409 means duplicate registration, duplicate membership requests or already-reviewed decisions. JSON read/write failures return 500 rather than silently losing existing data.

| Method | Endpoint | Input | Success | Permission |
|---|---|---|---|---|
| POST | /api/register | username, displayName, email, password | 201 safe user | Public; role forced to user |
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

## Proposed MongoDB design — not implemented

Use separate `users`, `groups`, `channels`, `messages` and, if needed, `uploads` collections. Replace username relationships with stable IDs; document a migration mapping from Phase 1 numeric IDs. Users need normalized unique username/email indexes. Channels need a unique compound index on groupId/name. Messages need a channelId/createdAt/_id index and cursor pagination. Define whether group ownership uses explicit adminIds after reviewing the briefing. Do not use Mongoose.

## Proposed Socket contract — not implemented

Authenticate the connection using the session. Before joining a room or accepting a message, check current group/channel membership on the server. Suggested events: `channel:join`, `channel:leave`, `message:send`, `message:created`, `presence:changed`, `membership:changed`. Define payloads, acknowledgements and error codes during implementation. Persist messages before emitting them; remove access immediately when membership is revoked. Do not trust usernames supplied by the sender. Handle disconnects, reconnection, duplicate sends and history pagination.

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

Recorded baseline: 9 backend test cases and 15 Angular test cases passed; production build passed. Browser walkthrough is a manual/agent-assisted check, **not an automated E2E test suite**. MongoDB, Socket.IO, image and browser E2E tests still need implementation before final submission. Do not claim full rubric testing from these baseline results.

## Design documents — pending

Preserve the current visual language and document these updated flows: login -> registration -> login; group directory -> parent-selected channel creation -> group with child channels. Provide desktop and mobile storyboards, then extend with actual chat/history/upload/error states. The original phase1.md references missing storyboard assets; those references are not evidence of delivered images.

## Shared styles

The global styles.css imports styles/theme.css (tokens and controls), styles/workspace.css (all authenticated layouts) and styles/auth.css (authentication layout). Page CSS files no longer duplicate shared controls. Join requests persist in the existing group JSON document, with request identity and review permission checked server-side; the normal member-assignment endpoint cannot bypass approval for Standard Users. The MongoDB migration must include these requests.
