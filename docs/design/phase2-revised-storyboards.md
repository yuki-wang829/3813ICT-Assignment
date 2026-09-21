# Revised Phase 2 storyboards

Revision date: 21 September 2026. These document the current implementation after development;
they are not a claim of pre-implementation design. Preserve the original Phase 1 PNGs and their Git
history. This revision adds the registration, request, profile, chat, audit and ban-directory flows.

## Page and state sequence

| Frame | Desktop arrangement | Narrow-screen arrangement | Action and resulting state |
|---|---|---|---|
| R1 Registration | Welcome panel beside labelled form | Form becomes primary content | Enter identity, age, password and confirmation; invalid fields block submission; server rejection remains visible |
| R2 Registration success | Success text replaces form | Same success message and sign-in link | Sign in with new credentials; registration itself grants no membership |
| G1 Group directory | Navigation rail and group cards | Stacked cards with wrapping controls | Request to join; pending status explicitly states not yet a member |
| G2 Membership review | Assigned admin sees pending queue within group | Review controls stay with applicant | Approve eligible applicant or reject with reason; history preserves the decision |
| Q1 Requests | Type-specific request form and own history | Forms and records stack vertically | Propose group/channel, deletion or report; required details depend on type |
| Q2 Request review | Eligible review queue and reasons | One decision record at a time | Different authorized reviewer approves/rejects; processing status can resume an interrupted approval |
| P1 Profile | Private fields and avatar upload panels | Single-column fields | Email read-only; edits require current password; show validation, upload and recovery states |
| C1 Chat | Channel rail + header + online list + scrollable history + fixed composer | One pane at a time; back button opens channel list | Select channel, read latest history, expand online list; own bubbles right, others left |
| C2 Image draft | File input and preview above message composer | Preview remains within available width | Select image, remove draft or send; only a sent image becomes visible to others |
| C3 Chat failure | Inline error with recovery link, preserved draft | Same recovery above composer | Lost access disables send; server/network errors do not silently discard draft |
| A1 Audit | Super Admin filters above paginated records | Filters stack; records remain readable | Choose type and UTC dates, apply/reset, load more; rejected filters produce an error |
| B1 Banned members | Expand within the administered group | Inline list on group card | Refresh or load next page; no restore/unban action |
| B2 System bans | Separate section below Users directory | List wraps names and review metadata | Super Admin sees completed historical bans after account deletion; private profiles remain hidden |

## Interaction map

Registration -> sign-in -> group request -> pending -> independent review -> eligible membership
-> all child channels -> chat -> saved history. Rejection returns the applicant to visible history
and permits a new application. Group/system bans deny future access; there is no cancellation or
unban workflow. Profile, Requests and Audit are separate authenticated routes with server authority.

## Responsive chat storyboard

Desktop has a 310-pixel conversation rail and a flexible message pane. The message pane stacks its
header, expandable online list, independently scrolling history, feedback and composer. On a narrow
screen the conversation rail and chat alternate rather than squeezing into two columns. Enter sends;
Shift+Enter inserts a line break. Images fit the bubble width. The default avatar and uploaded avatar
share circular dimensions.

[Desktop implementation frame](../verification/desktop-chat.png) and
[mobile implementation frame](../verification/mobile-chat.png) are screenshots from automated
acceptance, not wireframes or simulated functionality. The revised PDF includes these as labelled
implementation frames. 390×844 and 390×550 viewport checks passed; physical keyboard/phone behavior
and a complete keyboard-only audit remain to be verified.

## Feedback and accessibility decisions

Use explicit labels, semantic buttons, status/alert messages, disabled busy controls and visible
text for permissions and connection state. Do not communicate role/ban state solely through colour.
Keep rejection reasons with their request. Guard on the server even when a button is hidden.
Long names should wrap; wide directory tables provide a labelled keyboard-focusable scroll region.
Pagination has an explicit Load more control. These are design decisions, not a WCAG certification.
