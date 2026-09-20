# Group administrator assignments — 20 September 2026

## Scope and source

Implements the group-scoped promotion/demotion and last-administrator rules in
[Project Update 2](https://lms.griffith.edu.au/courses/32897/discussion_topics/351136)
and [Update 4](https://lms.griffith.edu.au/courses/32897/discussion_topics/351413).
This is one correction milestone, not completion of all administrator workflows.

## Data and migration

Each group now stores `admins: string[]` of immutable usernames. Every administrator
must exist and be a member; every group must retain at least one administrator.
The legacy account `role: group-admin` is retained for compatibility/display but does
not grant group authority. A Standard User account can be administrator of one group
and ordinary member of another.

On backend startup, groups missing `admins` are upgraded once: existing members with
legacy `group-admin` roles become administrators; when none exist, an existing Super
Admin member is used as a compatibility fallback. No external user is added. Existing
explicit assignments are preserved. The migration validates every group before writing
assignments; invalid groups stop startup for investigation rather than silently taking
ownership. JSON import supplies the same field. This migration is idempotent but is not
a cross-document transaction. Back up existing data before upgrading.

New groups temporarily assign their creator as administrator. The next request-workflow
milestone must replace direct Super Admin creation with user proposals, assigning the
approved requester as the group's administrator. This fallback is a legacy migration
policy, not a claim that the complete official creation workflow is implemented.

## API

`PUT /api/groups/:id/admins`, authenticated via the existing Bearer session:

```json
{"username":"user1","action":"promote"}
```

`action` is `promote` or `demote`. Only an explicitly assigned administrator of that group
can invoke it, including a Super Admin only when explicitly assigned. Promotion requires
an existing member. Self-demotion is allowed with a replacement; concurrent demotions
cannot empty the list. Success returns HTTP 200 and the updated group. A self-demoted
caller receives only their own join requests, unless the caller is the Super Admin.

Errors: 400 invalid input/non-member; 401 invalid session; 403 not assigned to the group;
404 missing group; 409 last administrator or target is not an administrator.
An idempotent promotion of an existing administrator returns the unchanged group.

Membership removal of an administrator returns 409: first promote a replacement and
explicitly demote the departing administrator. Account deletion is blocked while the
account administers any group. The old global role endpoint now returns 400 for authenticated
Super Admin requests and the UI directs users to Groups instead. Other callers still get 403.

## UI and verification

Groups displays administrator badges, Make group administrator / Demote administrator
buttons, and disables the last administrator's demotion and administrator membership
removal. API checks remain authoritative if another user changes the group after rendering.
Refresh groups to fetch assignments made elsewhere. Channel administration reads the
parent group's explicit assignments.

22 backend tests and 22 frontend tests pass; production build passes. Regression coverage
includes local promotion, unrelated-group rejection, immediate loss of management authority,
self-demotion, last-administrator protection, competing demotions, deletion prevention,
legacy migration failure/idempotence and client error feedback.

## Remaining scope

Super Admin retains the pre-existing override for general group/channel operations, except
administrator assignment; this must be reconciled with request-only workflows next.
Global legacy role labels elsewhere, group/channel proposals, age restrictions, bans,
audit logs, profile privacy, images, online roster and browser E2E remain pending.
The live ports 3000/4200 were found serving the separate Desktop/Week 9 exercise on this
machine; this milestone does not restart or modify that application. Restart the assignment
backend from its own directory before previewing the new API and migration.
