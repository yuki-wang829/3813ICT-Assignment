# Private profile editing — 20 September 2026

Specification Updates No 2: users can edit profile fields except email; profiles are private. Usernames are optional in the specification but are offered by this implementation, so they are editable too.

## User flow

Open My profile from Dashboard or Channels. Edit display name and username, optionally set a new password, and enter the current password to confirm. Email is read-only and rejected if supplied to the update endpoint. The separate age form uses the existing age-eligibility rules, including removal from groups and administrator replacement protection. Avatar editing is a future image milestone.

Username or password changes revoke other sessions, keeping the current session. Successful saves clear password inputs and refresh the browser's identity. Usernames remain 3–30 ASCII letters/numbers/underscore/hyphen; display names 1–80 trimmed characters; new passwords 8–128 characters.

## API and privacy

PUT /api/me/profile accepts username, displayName, currentPassword, optional newPassword. The current session identifies the only account that can be edited. Email/id/role changes return 400; an incorrect current password returns 403; unavailable usernames return 409. Passwords are hashed through the existing scrypt helper.

GET /api/me and login return only that account's own profile (including email/age). GET /api/users is now an identity directory containing only id, username, displayName and role; even Super Admin no longer receives others' email or age through it. Username/display name remain visible as group/chat identity, not a browsable private profile. No other-user profile endpoint exists.

Profile saves use the profile.update audit type. Credentials and field values are not copied to audit logs.

## Username references and recovery

A unique reservedUsernames _id reserves each old and new normalized handle for the stable numeric account ID. Others cannot reuse former handles, including after account deletion. This prevents historical username impersonation. Renaming updates group membership, assigned administrators, group bans, membership applications, legacy channel memberships, request ownership, duplicate-request keys and reported target names. Historical message labels and audit actors remain as originally recorded; message sender IDs remain stable.

A pendingRename marker is persisted before moving references. While it exists, HTTP permits only own-profile reading/updating and logout; Socket.IO access is refused. Startup recognizes a pending alias only when reserved to that account, allowing the owner to resume. My profile pre-fills the pending target username. Repeating the same change finishes reference updates before clearing the marker. A different target is rejected until recovery completes.

Operations remain serialized in one server process, with sequential cross-collection updates, not a transaction. Other users may temporarily see mixed labels during a rename; reads are not snapshot-isolated. Reservations can remain if an operation fails; a rename with persistence trouble should be resumed rather than starting another one. No multi-instance atomicity is claimed.

## Evidence

46 backend tests, 33 frontend tests and production build passed. Tests cover private directory data, immutable email/privileges, current-password verification, malformed fields, username conflicts, group/admin/request/ban reference preservation, reserved old handles, changed login credentials, other-session revocation, audit credential omission and interrupted-rename restart/recovery. Frontend tests cover mismatch rejection, allowed payload fields, clearing passwords, refreshing identity and failed saves. No new browser walkthrough is claimed.
