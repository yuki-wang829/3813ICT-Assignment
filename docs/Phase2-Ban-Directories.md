# Permanent ban directories — 21 September 2026

Addresses Update 4's requirement for group administrators to see banned group members and for
the Super Administrator to see permanently banned system accounts.

Groups now offers **View banned members** on groups the caller administers. Users displays
**Permanently banned system accounts** for the Super Administrator. Both use the shared BanList
component, common controls, explicit loading/empty/error states, refresh and cursor pagination.
There is no unban/restore control. The obsolete unused direct-delete method and misleading
permission-edit wording on Users were removed.

## API

- GET `/api/groups/:id/bans`: assigned administrator only, including for Super Admin. Returns
  `{items:[{id,username,displayName}],nextCursor}` with at most 30 names sorted by username.
  Optional `before` carries the previous page's last username (lexical continuation despite the
  parameter name). Source is the permanent group bannedUsers set. Deleted accounts retain their
  username in the list; available display names come from current directory identities.
- GET `/api/bans/system`: Super Admin only. Returns up to 30 completed approved system-ban
  records newest ObjectId first, with optional ObjectId `before`. Items contain id (request ID),
  userId, username, displayName, bannedAt, reviewedBy. No email, age, password or report narrative.
  Completed requests retain identity after account deletion. New approvals snapshot display name;
  historical requests without one fall back to username.
- Both return 401 for missing authentication, 403 for insufficient authority, 400 for invalid
  cursor. Group lookup can return 404. Reads recheck current authority. These endpoints do not
  grant chat or management access.

System directory intentionally lists **completed approvals**, not interrupted processing operations
or manual database-only banned-email entries without an approved report. Processing reports remain
in the Requests review workflow until completion. The permanent email enforcement registry remains
a separate data source. Older missing names are not invented or recovered from deleted private data.

## Verification

54 backend tests and 42 frontend tests passed; production build passed without budget warnings.
New checks cover scope denial, deleted identities, private-field omission, malformed cursors,
non-overlapping pages, cancelled stale component requests and clearing data after access denial.
Browser E2E adds group expansion and system-directory rendering using explicitly seeded historical
ban fixtures; actual moderation approval semantics remain covered by real HTTP tests.
