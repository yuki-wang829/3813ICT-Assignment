# Resource request workflows — 20 September 2026

Implements the three workflows designed in [request-workflows.md](design/request-workflows.md)
against Project Updates 2, 4 and 5. This supplements the separate group-membership application
flow; it does not yet migrate membership-request history or add membership rejection reasons.

## Behaviour

| Request | Who submits | Who reviews | Approval effect |
|---|---|---|---|
| group-create | Signed-in user other than Super Admin | Super Admin | Creates group; requester becomes first member and administrator |
| group-delete | Assigned group administrator other than Super Admin | Super Admin | Removes group and its child channels |
| channel-create | Existing group member | Different assigned administrator of that group | Creates channel under the proposed group |

Self-review is forbidden. A sole group administrator who proposes a channel needs another
assigned administrator to review it. Super Admin has no override for channel proposals unless
explicitly assigned as a different administrator of the group. Requests cannot be cancelled.
Rejection requires a reason. Rejected and approved requests remain visible to their requester;
resubmission creates a separate record. The review queue contains only pending/in-progress
requests within the current reviewer's scope. Refresh retrieves changes by other users.

Direct POST /api/groups, POST /api/channels and DELETE /api/groups/:id no longer mutate data:
authorized legacy calls return 403 directing the caller to requests (earlier authorization or
parent validation may reject an invalid call first). Obsolete frontend creation/deletion methods
and forms are removed. Existing direct channel deletion and member management are outside this
milestone and still follow the prior rules.

## API

All endpoints require the existing Bearer session. Requester/reviewer identity and status come
from the server, never client payload fields.

### POST /api/requests

```json
{"type":"group-create","name":"Study circle","description":"Weekly study","minimumAge":18,"themeColor":"#315da8"}
```

```json
{"type":"channel-create","groupId":1,"name":"Study questions","description":"Ask for help"}
```

```json
{"type":"group-delete","groupId":1,"reason":"The community has finished its project."}
```

201 returns the request. Names are trimmed, 1–80 characters, unique case-insensitively in the
resource's scope. Description/deletion reason: 1–500 characters. Group ID: positive integer.
Minimum age: integer 0–120; theme colour: six-digit hexadecimal #RRGGBB. These proposal fields
are persisted; age enforcement and colour inheritance remain the next milestone.
Duplicate active requests by the same requester/type/target/name return 409. No resource is
created/deleted at submission time.

### GET /api/requests?scope=mine|review&before=<cursor>

200: `{items: Request[], nextCursor: string|null}`. Each page contains up to 30 newest requests,
ordered by ObjectId descending. `before` is optional, a 24-character hexadecimal ObjectId.
My requests includes all outcomes; review includes pending and processing only. Another user's
private history is not returned. The two UI lists have independent cursors and Load more controls.

### PUT /api/requests/:id

```json
{"action":"approve"}
```

```json
{"action":"reject","reason":"Please provide a more specific purpose."}
```

200 returns the updated request. Rejection reason: trimmed 1–500 characters. Invalid fields
return 400, invalid session 401, wrong reviewer/self-review 403, missing request 404,
already-reviewed request, duplicate name or now-ineligible requester 409. Database errors 500.
An ineligible pending request can be rejected with an explanation. Approval rechecks current
requester existence and group membership/administrator status. Repeated final decisions return
409; the UI preserves input on failure and supports refreshing stale queues.

## Data and recovery

`requests` stores `_id`, type, requester, optional groupId/groupName snapshot, details, status,
requestedAt, optional reason, reviewedBy, reviewedAt, resultId and internal activeKey.
Public responses expose string `id` and omit activeKey. Indexes: unique sparse activeKey;
requester/_id; status/type/groupId/_id. Finishing a request removes activeKey, allowing a new
proposal without overwriting history.

The existing single-process HTTP mutation queue serializes reviews. Approval first persists
`processing` and a stable numeric resultId. Resource creation uses idempotent upsert with that
ID; deletion is repeatable. Successful effects are followed by status approved. After an
interruption, the current authorized reviewer can Resume approval. Rejection is disallowed
once effects have started. Tests cover recovery after resource creation and partial deletion.

This is not a cross-collection transaction or multi-instance guarantee. While processing, data
may temporarily reflect partially applied approval. A resource/requester changed externally or
a reviewer losing authority during recovery may require investigation. Group deletion makes
message history inaccessible but retains stored messages, matching the earlier retention policy.

## UI and verification

Requests is a lazy protected Angular page using signals, FormsModule and the existing HTTP
interceptor. It reuses global colour/control tokens, uses two history columns on wide screens
and one on narrow screens, has labelled inputs, live feedback, pending controls, and keeps form
values/rejection reasons after failures. Groups, Channels and Dashboard provide entry links.

- Backend: 29 tests pass, including seven resource-workflow tests for role scope, forged identity,
  pending-only submission, duplicates, self-review, stale eligibility, rejection/history, deletion,
  recovery, validation and pagination, plus existing API/Socket tests.
- Frontend: 26 tests pass, including four request-page HTTP contract tests.
- Production build passes without budget warnings.
- Browser walkthrough on isolated test database: user1 submitted a group proposal and saw pending;
  Super Admin saw it in Review queue, approved it, and Groups showed the new group with user1 as
  its sole member and assigned administrator. Desktop page layout visually inspected.
- Preview used a copy of production build on 4300 with only API URL changed to isolated backend
  4301, because 3000/4200 served the unrelated Week 9 exercise. It did not modify application data.
- This walkthrough is not a committed automated browser E2E suite; mobile interaction and the full
  final specification still need separate verification.

Run `npm test` in server with MongoDB available; `npm test -- --watch=false` and `npm run build`
in client. Remaining work includes age enforcement, group-level channel access, membership
rejection history/reasons, bans/reports, complete audit logs, profile privacy, images and online roster.
