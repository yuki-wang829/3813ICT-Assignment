# Current REST and Socket.IO contract

Reviewed against source on 21 September 2026 (authority correction on 21 September 2026).
This describes actual behavior, including disabled legacy endpoints, rather than assumed requirements.

## Transport, authentication and errors

Development API: `http://localhost:3000`. JSON requests use `Content-Type: application/json`;
JSON bodies are limited to 32 KB. All `/api` endpoints except registration/login require
`Authorization: Bearer <token>`. Login creates a random 64-character hexadecimal token with an
eight-hour session. MongoDB stores its SHA-256 hash; expiry is checked on each request as well as
by TTL cleanup. Pending username recovery limits access to `/me`, `/me/profile` and `/logout`.

Errors are JSON `{ "message": "..." }`. Invalid login adds `"success": false`.
400 = validation; 401 = unauthenticated/expired; 403 = denied; 404 = missing;
409 = duplicate/stale state/conflict; 413 = body too large; 500 = server failure.
Legacy guards may deny a request before reaching a disabled route. Unknown routes are not a
supported JSON contract. IDs for users/groups/channels are positive numbers; request/media/message
IDs are ObjectId hex strings. Response timestamps serialize to ISO 8601 strings.

## User response models

- **DirectoryUser:** `id, username, displayName, role, avatarId` (nullable).
- **OwnProfile:** DirectoryUser plus `email, age` (nullable), `pendingUsername` (nullable).
- **Registration result:** created user without password, normalized index keys, age or `_id`;
  currently includes the registering user's email. It does not log the user in.
- Group management responses omit `_id`/`nameKey`; membership request visibility varies by role.
- Channel directory responses derive `members` and `themeColor` from the parent group.

## Accounts and profile

| Method/path | Input | Success | Authority/constraints |
|---|---|---|---|
| POST `/api/register` | username, displayName, email, password, age | 201 registration result | Public; role forced to user; email lowercased; blocked emails denied |
| POST `/api/login` | username, password | 200 `{success:true,token,user:OwnProfile}` | Public; username lookup case-insensitive |
| GET `/api/me` | — | 200 OwnProfile | Current account |
| POST `/api/logout` | — | 204 empty | Deletes current session |
| GET `/api/users` | — | 200 DirectoryUser[] | Signed-in identity directory, no email/age |
| PUT `/api/me/profile` | username, displayName, currentPassword, optional newPassword | 200 OwnProfile | Own account; rejects email/role/id edits; revokes other sessions after username/password change |
| PUT `/api/me/age` | age | 200 `{age,removedFrom:string[]}` | Own account; removes ineligible memberships; sole eligible admin must arrange replacement |

Username: 3–30 ASCII letters/digits/underscore/hyphen. Display name: 1–80 trimmed characters.
Email: basic server format check, max 254. Password: 8–128 characters. Age: integer 0–120,
self-reported rather than identity verified. Previous usernames remain reserved to their account ID.
Profile updates require the current password; optional empty newPassword means unchanged.

```http
POST /api/register
Content-Type: application/json

{"username":"demo_new","displayName":"Demo Student","email":"demo_new@example.com","password":"ExamplePass123","age":21}
```

```json
{"success":true,"token":"<64-hex-session-token>","user":{"id":4,"username":"demo_new","displayName":"Demo Student","role":"user","avatarId":null,"email":"demo_new@example.com","age":21,"pendingUsername":null}}
```

The latter is an illustrative **login** response, not the registration response; numeric IDs vary.

## Groups, channels and membership

| Method/path | Input | Success | Current authority |
|---|---|---|---|
| GET `/api/groups` | — | 200 group array | Signed-in; own join history, review history for assigned admins |
| POST `/api/groups/:id/requests` | `{}` | 201 `{requestId,username,status:"pending",requestedAt}` | Eligible non-member, not banned, no pending application |
| PUT `/api/groups/:id/requests/:username` | action approve/reject; reason for rejection; optional requestId | 200 updated group | Assigned group admin; self-review denied; current age/ban rechecked |
| PUT `/api/groups/:id/admins` | username, action promote/demote | 200 updated group | Assigned admin only; target existing eligible member; must retain at least one admin |
| PUT `/api/groups/:id/details` | name, description, themeColor | 200 updated group | Assigned admin only |
| PUT `/api/groups/:id/minimum-age` | minimumAge | 200 `{id,minimumAge,removedCount}` | Assigned admin; retain eligible admin; ineligible members removed |
| GET `/api/channels` | — | 200 channel array | Signed-in directory; listing does not grant chat access |
| PUT `/api/channels/:id/details` | name, description | 200 channel plus themeColor | Assigned parent admin; cannot change parent via payload |
| DELETE `/api/channels/:id` | — | 200 `{message}` | Assigned parent admin; special protection for group 1 channel named general |
| PUT `/api/groups/:id/members` | Any legacy payload | 403 denied | Direct member assignment disabled for every role |

Names: 1–80 trimmed characters; descriptions: 1–500; colour: six-digit `#rrggbb`;
minimumAge: integer 0–120. Names are case-insensitively unique globally for groups and within
one parent for channels. Rejection reasons are trimmed 1–500 characters. New membership
applications append history; requestId protects against reviewing a newer application by accident.
Omitting it selects the latest application. Channel access requires current eligible parent-group
membership and no group ban; legacy stored channel.members is not authorization.

**Authority correction:** group management and private review history require explicit assignment,
including for a Super Admin. Every membership review rejects the caller's own username.
All accounts use membership requests; the legacy add-member endpoint is disabled. Global role
labels do not grant membership or group authority. The group 1 general-channel protection is name-dependent, a limitation of the current implementation. Channel deletion makes old history/media inaccessible through normal
channel authorization but does not physically delete those collections' rows.

## Resource and moderation requests

| Method/path | Input/query | Success |
|---|---|---|
| GET `/api/requests` | scope=mine or review; optional before=24-hex cursor | 200 `{items:Request[],nextCursor}` (string or null) |
| POST `/api/requests` | One of the type-specific payloads below | 201 Request |
| PUT `/api/requests/:id` | action approve/reject; reason required for rejection | 200 updated Request |

Lists contain up to 30 records, descending ObjectId. `mine` includes the caller's history;
`review` includes pending/processing requests the caller can currently review. Request fields:
`id,type,requester,details,status,requestedAt`, optional `groupId,groupName,targetId,resultId,
reviewedBy,reviewedAt,reason`. Internal activeKey and targetEmail are excluded.

| type | Additional input | Submitter | Reviewer |
|---|---|---|---|
| group-create | name,description,minimumAge,themeColor | Non-Super Admin meeting proposed age | Super Admin |
| group-delete | groupId,reason | Assigned group admin, not Super Admin | Super Admin |
| channel-create | groupId,name,description | Eligible group member | Different assigned parent admin |
| group-ban | groupId,target (username),reason | Group member; target in same group | Different assigned group admin, not target |
| system-ban | target (username),reason | Non-Super Admin | Super Admin |

Requesters cannot approve their own generic requests; a report's target cannot review it. Reporting
self or Super Admin is prohibited. Before a ban, a target administrator must be replaced/demoted.
Group bans prevent rejoining that group permanently. System bans persist the lowercased email,
revoke sessions and delete the account; that email cannot register again. Requests have no cancel
operation. Approval uses pending → processing → approved, with stable intent/result IDs for retries.
A processing request must resume approval rather than be rejected. A rejected request keeps reason
and review metadata. Current authority/eligibility is checked server-side, not trusted from the UI.

```json
{"type":"group-create","name":"Study Circle","description":"Weekly study sessions","minimumAge":18,"themeColor":"#227755"}
```

```json
{"action":"reject","reason":"Please clarify the intended group topic."}
```

## Media

| Method/path | Body/query | Success | Rules |
|---|---|---|---|
| POST `/api/media/avatar` | Raw PNG/JPEG/WebP bytes | 201 `{id,kind:"avatar"}` | Own avatar updated |
| POST `/api/media/chat?channelId=1` | Raw PNG/JPEG/WebP bytes | 201 `{id,kind:"chat"}` | Current eligible member of that channel's parent |
| GET `/api/media/:id` | — | 200 binary image/webp | Signed-in for avatars; chat membership plus owner or published message |

Use the file MIME type as Content-Type, **not multipart/form-data**. Maximum 5 MB and 16 million
pixels; decoder validates the actual still-image format. Sharp converts to WebP, up to 256×256 for
avatars or 1600×1600 for chat. Reads use private/no-store caching. Uploading alone does not publish
a chat image; sending its ID through message:send does. Unsent uploads and previous avatars are
not automatically garbage-collected.

## Audit

GET `/api/audit` is Super Admin only. Optional `type`, `from`, `to` (inclusive UTC calendar dates,
YYYY-MM-DD) and opaque `before` cursor. Response: `{items,types,nextCursor}`, max 30, newest-first
by occurredAt then ObjectId. Invalid filters/cursors return 400. Item fields include id, type,
occurredAt, actor, resource, httpStatus and operation-dependent subject/action/requestType.

Types: account.register, account.login, profile.age, profile.update, media.upload, group.age,
group.edit, channel.edit, membership.request, membership.decision, membership.add, group.admin,
channel.delete, request.submit, request.decision. Only successful allowlisted operations are logged;
reads, failed attempts, logout and every chat message are not audit entries. Domain mutation and
audit insert are sequential, not transactional: an audit failure can return 500 after a mutation.

## Disabled legacy routes

Direct POST `/api/groups`, POST `/api/channels`, DELETE `/api/groups/:id`, DELETE `/api/users/:id`,
PUT `/api/channels/:id/members`, and member action remove are denied (403 after applicable guards).
POST `/api/users` returns 405 for an authorized Super Admin; other callers may receive 403.
PUT `/api/users/:id/role` returns 400 for an existing target to an authorized Super Admin (404 if
missing). Use registration, group-scoped admin management and request workflows instead.

## Socket.IO

Connect with `auth: {token}`; no token in URL. Default allowed browser origins are localhost:4200
and 127.0.0.1:4200. Handshake failure produces connect_error. Each client command requires an ack;
commands without an ack callback are ignored. Ack envelope is `{ok:true,...}` or
`{ok:false,code,message}`. Each connection allows at most 30 commands per 10-second window;
maximum Socket.IO payload is 16 KB. Image bytes use REST instead.

| Client command | Payload | Successful ack fields |
|---|---|---|
| channel:join | `{channelId}` | channel, members, messages, before |
| channel:history | `{channelId,before?}` | messages, before |
| channel:leave | `{}` | No additional fields |
| message:send | `{channelId,clientId,text,imageId?}` | message |

`channel` = id,name,groupName,themeColor. `members` contains id,username,displayName,avatarId,
isGroupAdmin, never email/age. History: max 50 messages ascending within the page; before is the
oldest ID when more history exists, otherwise null. Sending requires joining the selected channel.
Text must be a string, max 2000 characters; trimmed empty text requires an image. clientId matches
16–64 ASCII letters/digits/hyphens (UUID works). Same sender/clientId retry returns the same saved
message; changed channel/text/image yields CONFLICT. Sender identity is always server-derived.

Message = id,channelId,clientId,senderId,username,displayName,text,imageId,avatarId,isGroupAdmin,
createdAt. Current avatars/admin flags are resolved when history loads; stored sender names remain
historical. Clients merge by message ID because broadcasts/retries can repeat delivery.

| Server event | Payload | Meaning |
|---|---|---|
| message:created | Message | Persisted before delivery; recipients reauthorized |
| presence:changed | `{channelId,username,action}` (joined or left) | Account-level transition; multiple tabs deduplicated |
| presence:roster | `{channelId,members,channel?}` | Current roster and channel metadata |
| access:revoked | `{message}` | Session/membership no longer valid; client clears history and disconnects |

Socket codes include INVALID, UNAUTHORIZED, FORBIDDEN, CONFLICT, RATE_LIMIT and SERVER_ERROR.
HTTP mutations trigger revalidation; a five-second timer is a fallback. Reconnect re-joins and
reloads latest history. Presence and mutation serialization are single-process features, not a
multi-server distributed design. The client uses an eight-second ack timeout and retains drafts
for retries. Permission failure is not proof of a disconnected network.

## Permanent ban directories (21 September addition)

GET `/api/groups/:id/bans` requires explicit group administrator assignment; GET `/api/bans/system`
requires Super Admin. Both return `{items,nextCursor}` with max 30. Group items have id, username,
displayName; system items additionally have userId, bannedAt, reviewedBy. Group continuation uses
`before=<last username>` in ascending lexical order; system uses `before=<last request ObjectId>`
in descending ID order. 400 invalid cursor, 401 unauthenticated, 403 denied, 404 absent group.
See [source/retention and privacy limits](Phase2-Ban-Directories.md). Only completed system ban
approvals are listed. No email/report narrative or restoration operation is exposed.
