# Group authority correction — 21 September 2026

Source: locally supplied Specification Updates No 2.docx and No 4.docx, re-extracted and read
for this change. Update 2 states that users request to join and administrators cannot self-approve;
Update 4 says the group administrator controls a group after its creation, with deletion returning
to the Super Administrator. The latter supports removing the legacy cross-group override.

## Changed behavior

- All group mutation authorization uses explicit groups.admins membership. The Super Admin keeps
  system-level generic request review and audit access, but gains no automatic local group authority.
- GET /api/groups returns other users' join histories only to assigned group admins. Unassigned
  callers, including the Super Admin, see only their own applications.
- Membership decisions reject self-review explicitly, including inconsistent imported records.
- PUT /api/groups/:id/members always denies direct membership assignment. This includes accounts
  with the legacy global group-admin role. Users apply; a different assigned admin approves; then
  an assigned admin may promote the existing member through /admins.
- The misleading Assign an administrator form (which actually added membership) was removed.
  Existing-member promotion/demotion remains. Channel management controls match server authority.
- Existing data is not rewritten. Explicit Super Admin assignments from legacy migration remain
  valid assignments; no new group is assigned to that account automatically by this change.

## Verification

52 backend tests passed, including unassigned Super Admin private-history/approval/deletion denial,
legitimate assigned-admin review/deletion, all-role direct-add denial and explicit self-review denial.
39 frontend tests passed; production build passed without budget warnings. The frontend regression
checks that unassigned Super Admin and self-review do not issue a decision request.
11 browser E2E scenario checks passed for the existing two-account image/chat and narrow-layout flow.
The new permission checks are HTTP/component regressions, not a newly recorded browser admin workflow.

The API contract and main Phase2.md now reflect this behavior. Earlier milestone documents remain
historical; their old Super Admin override/direct assignment statements no longer describe current code.
Final client-meeting reconciliation, banned-account directory presentation, complete accessibility
and final submission materials remain outstanding.
