# Phase 1 corrections - 9 September 2026

Name: Yuxin Wang / s5415967 / Wednesday 3:00 PM workshop.

This addendum describes the current corrected prototype. It supersedes the submitted phase1.md where that document describes administrator-created Standard Users or direct assignment of Standard Users to groups. Requirements come from the student's reported teacher feedback, the assignment PDF and the Canvas rubrics.

## Membership flow

1. A user registers their own Standard User account.
2. A non-member discovers a group and selects **Request to join**.
3. The pending request persists on the server, without changing group membership.
4. A Super Administrator or a Group Administrator belonging to the group reviews its **Join requests** queue.
5. **Approve** adds the user to members and records approved status; **Reject** records rejected status without adding membership.
6. The applicant reloads the group list or selects **Refresh requests** to see the outcome. Rejected applicants may submit another request.
7. Approved group members may subsequently be assigned to child channels. Group approval does not automatically add the user to every channel.

Only the current signed-in user can apply for themselves. The server ignores forged applicant identities. Ordinary users cannot review requests; unrelated Group Administrators cannot review them. The legacy member-add endpoint rejects Standard Users so that administrators cannot bypass the workflow. Existing members are preserved when upgrading the prototype. Administrator account assignment remains separate from ordinary-user applications.

Requests are stored in the group's `joinRequests` array with `username`, `status`, `requestedAt`, and optional `reviewedAt` / `reviewedBy`. There is one latest request per user per group. Pending duplicates and already-reviewed decisions return HTTP 409. Deleting a user removes their requests; deleting a group also removes its contained requests. Old JSON files without this field work without a data reset.

## Endpoints

- `POST /api/groups/:id/requests`, authenticated, empty body, returns 201 with the pending request. Membership is unchanged.
- `PUT /api/groups/:id/requests/:username`, authorized group administrator, `{ "action": "approve" }` or `{ "action": "reject" }`, returns the updated group.
- `GET /api/groups` includes only the caller's requests unless they can manage the group.
- `PUT /api/groups/:id/members` can remove members or assign administrator accounts. It cannot add Standard Users.

## Shared presentation

The blue/white visual language now uses global theme variables for colors, typography, borders, controls, status messages, focus indicators and spacing. Shared shell and responsive navigation cover Dashboard, Users, Groups and Channels; login and registration use the same controls. The new role, request and approval controls no longer rely on unstyled browser defaults.

Maintain shared files under `client/src/styles/`, imported once through `client/src/styles.css`. Component CSS files intentionally contain only a pointer to these files. Mobile navigation includes labels; wide user tables scroll within an accessible region.

## Verification

From server: `npm test` (9 cases). From client: `npm test -- --watch=false` (15 cases), then `npm run build`. API tests cover pending state, approval/rejection, duplicate requests, unauthorized decisions, direct-add bypass, resubmission and persistence across server restarts. Angular tests cover request identity, duplicate-click prevention, unchanged pending membership, reviewer permissions and stale-decision errors. Interactive browser testing uses disposable data copies and is not an automated E2E suite.

See [the Chinese guide](修改说明与完成计划.md) for startup and demonstration steps. Phase 2 MongoDB and Socket.IO implementation is still outstanding.
