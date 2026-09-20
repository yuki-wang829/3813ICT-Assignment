# Reports and permanent bans — 20 September 2026

Source: Specification Updates No 2, especially report-before-ban, no self-approval, permanent group bans, system account deletion and permanently disabled email. This milestone does not complete the entire Phase 2 rubric.

## User flow

Open Groups → Requests and approvals. Select Report a group member or Report a user to Super Admin, enter the exact username and a 1–500 character explanation. Group reports require both accounts to be members. The independent reviewer uses the existing Review queue; the reporter sees the result and any rejection reason in My requests.

Group reports are decided by an assigned administrator in that group. System reports are decided only by the Super Administrator. Neither the reporter nor the reported user may decide the report. The Super Administrator cannot submit system-ban requests or be a ban target. Duplicate active reports from the same reporter, for the same target and scope, return 409. Reports remain pending until a decision; rejection requires a reason.

Before approval, a reported administrator must have their responsibilities transferred and be demoted: for group bans in that group, for system bans in every administered group. Existing administrator-management rules prevent leaving a group without an administrator.

## API and data

POST /api/requests adds two types:

- `{type: "group-ban", groupId, target: username, reason}`
- `{type: "system-ban", target: username, reason}`

PUT /api/requests/:id uses the existing approve/reject contract. Current database assignments authorize reviewers. Existing paginated mine/review queries include these requests, excluding self-review and reported-user review.

Group approval atomically adds the username to `groups.bannedUsers` and removes membership/admin assignment, then clears legacy channel membership. Admission requests, admission approval, direct administrator addition and Socket.IO access cannot bypass the ban. No unban endpoint exists.

System approval stores a lower-case email in `bannedEmails` using the email as MongoDB's unique `_id`, invalidates sessions, removes memberships and deletes the account. Registration checks this permanent record case-insensitively; HTTP and Socket.IO authentication also check it, even if deletion was interrupted. Email is not exposed in request API responses. Existing messages and request histories remain as records.

Direct DELETE /api/users/:id and direct group-member removal now return 403 with instructions to use reports. The UI links to Requests instead of offering direct deletion/removal.

## Recovery and limitations

Approval persists processing intent before effects. Repeating a processing approval resumes idempotent cleanup. A reviewer must still be authorized, and target administrator assignments are rechecked. System email enforcement is written before account cleanup. This is a single-process serialized application with sequential cross-collection operations, not a transactional multi-instance deployment. Group bans apply to the existing username; the specification permits creation of another account. Deleted groups do not retain a separate group-ban registry.

Report history is not yet a dedicated, filterable Super Administrator audit-log page. Complete profile privacy, images, inherited group colours, online roster and final browser demonstration remain separate audit items.

## Evidence

39 backend tests, 29 frontend tests and production build passed. Automated tests cover independent approval, unauthorized decisions, reasons, duplicate reports, administrator protection, permanent group readmission rejection, system email reuse prevention, session revocation, interrupted cleanup recovery and live Socket.IO revocation after actual HTTP approval. The frontend test verifies report submission and retained input after failure. No new browser walkthrough is claimed.
