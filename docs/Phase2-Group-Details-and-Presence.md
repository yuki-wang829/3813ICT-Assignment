# Group details, inherited themes and online presence

Implemented 20 September 2026.

## Editing and authorization

Assigned group administrators can use **Edit group details** on Groups to update the name,
description and theme colour. Existing minimum-age editing remains separate. On Channels,
**Edit channel** changes the channel name and description. A channel cannot be moved to another
group using this endpoint. An unassigned Super Administrator cannot bypass group assignment.

- `PUT /api/groups/:id/details`: name (1–80 trimmed characters), description (1–500), themeColor (`#rrggbb`).
- `PUT /api/channels/:id/details`: name and description with the same limits.
- Existing unique indexes reject duplicate names. Failed edits retain their draft.
- Successful updates are recorded as `group.edit` and `channel.edit` in the audit log.

Channels derive their theme from the parent group on the server, rather than storing a separate
editable colour. Group/channel directory cards and the active chat heading show the theme as an
accent. Open chat metadata refreshes with the roster; other directory views refresh when reloaded.

## Online participants

Expand the online participant list in chat to see display names, avatars and assigned Group Admin
badges. Presence is scoped to the current channel and keyed by stable account ID. Multiple tabs
count as one participant; a leave notification occurs only when the last connection leaves.
Joining, switching channel, disconnecting and permission revalidation rebuild the roster.
Membership or age restrictions remove revoked connections. Periodic revalidation runs every five
seconds as a fallback. No email or age is exposed in participant entries.

`presence:roster` contains `channelId`, `members` and current channel metadata. Join acknowledgments
also include the roster. The frontend ignores snapshots for another channel and clears online
state on disconnect. Stored message history resolves current administrator badges when loaded;
existing message bubbles are not rewritten on every role change.

Presence is in-memory for one Node.js process. It is not a distributed presence implementation.

## Validation

- Backend: **50 tests passed**, including assigned-admin authorization, invalid colours,
  duplicate names, theme inheritance, prevented channel reassignment, multi-tab deduplication,
  last-tab departure, private-field omission, live metadata/role updates and revoked access.
- Frontend: **38 tests passed**, including roster filtering, connection cleanup and retained edit drafts.
- Angular production build passed without budget warnings; `git diff --check` passed.
- This milestone has not yet had a dedicated interactive browser walkthrough. Final rubric
  reconciliation and demonstration evidence remain outstanding; these results do not claim
  that the whole assignment is complete.
