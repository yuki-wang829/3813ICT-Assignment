# Browser acceptance — 20 September 2026

Scope: desktop Chrome, production Angular build from commit `154e6b5` plus the access-error
wording fix in this milestone. Real Express/MongoDB/Socket.IO services ran against an isolated
test database at ports 4300/4301. Production data and existing ports 3000/4200 were untouched.
Browser automation operated visible forms and links; this is an observed walkthrough, not a
checked-in automated E2E suite. No Canvas submission was made.

| Scenario | Observed result |
|---|---|
| Register new user with display name, username, email, age and matching password | Success message; new account could sign in as Standard User |
| New user requests General Community membership | Awaiting approval; member count remained 3; page stated user was not yet a member |
| Assigned Group Admin approves the request | Success message; member count became 4 |
| Assigned administrator edits name and theme colour | Saved; chat heading and sidebar used new name, chat top border displayed selected green |
| Open online list in chat | One member, own-account label and Group Admin badge |
| Send text through chat composer | Message displayed with administrator badge and timestamp; composer cleared |
| Reload chat | Saved message still displayed |
| Sign out and sign in as newly approved member | Member could enter channel and read administrator's saved message |
| Directly navigate to channel in another group | Access denied; image input, message input and Send disabled; no other-group history exposed |
| Follow revised access-error recovery link | Returned to group directory |

The denied-channel screen previously offered only Sign in and retained a Connecting subtitle.
The template now offers View groups and membership, labels the channel unavailable and describes
re-login as relevant to an expired session. Rebuilt production output and repeated the denied
access flow successfully. This was a template-only correction; backend behavior is unchanged.

## Remaining acceptance work

- Browser-native avatar/image file selection and send flow (API image tests and earlier render
  checks do not substitute for native upload walkthrough).
- Simultaneous independent browser sessions for realtime delivery, moderation/revocation and
  reconnect recovery; backend socket tests cover these rules but are different evidence.
- Narrow viewport, keyboard-only navigation and larger datasets.
- Final document reconciliation: complete REST/Socket examples, architecture, test inventory,
  revised storyboards, student/workshop identity and final PDF/raw Markdown submission package.
- Complete client-meeting specification review; confirm marker access and delivery branch.

Existing automated baseline: 50 backend and 38 frontend tests passed in the preceding milestone.
This milestone reran the production build (passed with no budget warning), not those unchanged
suites. The walkthrough does not establish that every rubric item is complete or predict a grade.

## Subsequent automated coverage

The later [repeatable browser E2E suite](Phase2-Browser-E2E.md) now verifies file-input avatar/chat
uploads, independent two-account realtime delivery, image persistence and narrow/reduced-height
layouts. Its 11 checks passed. This supersedes those pending items above within the documented
scope; operating-system file chooser interaction, physical-phone keyboard behaviour and the other
listed final acceptance work are not claimed complete.
