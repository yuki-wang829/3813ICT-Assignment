# Demonstration and submission checklist

Prepared 21 September 2026. This is a preparation aid, not a Canvas submission receipt.

## Before the demonstration

- Confirm name, student number and workshop from the existing Phase2.md against your enrolment.
- Confirm the correct marker has repository access and the exact delivery branch/commit is clear.
- Back up your working database. Use an isolated database for destructive demonstrations.
- Start MongoDB, the API on 3000 and Angular on 4200 once each; avoid competing copies.
- Use separate browser profiles/contexts for user/admin sessions; ordinary tabs share localStorage.
- Record the current test results and disclose what has not been tested.

## Suggested live demonstration

| Step | Demonstrate | Explain in your own words |
|---|---|---|
| 1 | Register and sign in as a new account | Server forces user role; password hash and hashed expiring session token |
| 2 | Request group membership | Pending request does not grant access; current age/ban state matters |
| 3 | Switch to assigned admin and review | Server checks assignment, self-review restriction and rejection reason |
| 4 | Enter a child channel | Access inherits parent membership; legacy channel members are not authority |
| 5 | Send text/image between independent sessions | Save before broadcast, client-generated retry ID and message-ID deduplication |
| 6 | Reload and page history | Mongo persistence, cursor ordering, protected image fetch |
| 7 | Edit group theme and view online members | Parent-derived theme and account deduplication across connections |
| 8 | Show profile and avatar | Owner-only email/age, fixed email, password-confirmed edits |
| 9 | Show a completed report and ban directory | Independent review, permanent email denial, deleted identity history |
| 10 | Show Super Admin audit filters | Allowlisted successful operations, UTC dates, known nontransactional gap |
| 11 | Open tests and Git history | Distinguish unit/HTTP/socket/browser evidence and genuine incremental commits |

Be ready to explain failure cases: denied channel, expired session, duplicate retry, stale request,
last administrator, interrupted approval and invalid image. Demonstrate only understood code;
AI assistance does not replace the individual understanding required by the assignment.

## Before uploading

- Complete remaining client-meeting/announcement reconciliation and resolve documented ambiguities.
- Review the PDF visually; regenerate it after any code or documentation change.
- Include the required identity and repository details plus the raw Markdown. The review PDF includes
  a raw Phase2.md appendix and the standalone Markdown remains in the repository.
- Verify linked documents are present in the branch. A historical PDF is not automatically current.
- Confirm the recorded deadline/timezone in Canvas and attend the required Week 12 demonstration.
- Upload through Canvas yourself or explicitly authorize that separate action; save its receipt.

The generated PDF is labelled REVIEW DRAFT until these checks are complete. No mark is promised,
and no assertion is made that all course materials have been fully reconciled.
