# Age rules and inherited channel access

Implemented 20 September 2026. This is one Phase 2 milestone, not a claim of full assignment completion.

## Rules

- Registration requires a self-reported integer age from 0 to 120. This is not identity verification.
- Existing accounts have no invented age. They retain access to unrestricted groups (minimum 0); they must enter an eligible age on Groups before using restricted groups.
- An approved group member can use all child channels. Stored legacy channel member lists no longer authorize access; the directory derives members from the parent group and current ages.
- Group applications, membership approval, group/channel creation proposals and their approval check current age eligibility.
- Only assigned group administrators can change the age limit. Raising it removes ineligible members and administrators, but a change that leaves no eligible administrator fails.
- Lowering your age removes memberships for which you are no longer eligible. A sole eligible administrator must arrange an eligible replacement first. Raising age or lowering a threshold does not automatically rejoin removed users.
- Socket history, sending and live delivery check current membership and age. Permission changes revoke active chat access.
- Other users' age is omitted from directory responses. The current user's login and `/api/me` responses include their own age (null if unknown).

## API additions and changes

| Endpoint | Contract |
|---|---|
| POST /api/register | Existing fields plus required numeric age |
| PUT /api/me/age | `{age}`; returns `{age, removedFrom: string[]}`; session identity only |
| PUT /api/groups/:id/minimum-age | `{minimumAge}`; returns `{id, minimumAge, removedCount}`; assigned administrator only |
| PUT /api/channels/:id/members | Disabled; manage parent membership instead |

Invalid ages return 400, unauthorized operations 403, and administrator-retention or stale approval conflicts 409. Minimum age 0 means unrestricted.

## Verification

33 backend tests and 27 frontend tests passed; production Angular build passed. Tests use isolated MongoDB databases, including actual HTTP and Socket.IO clients. Added coverage checks invalid registration ages, private age data, session-bound edits, exact-threshold admission, stale pending applications, eligible administrator retention, inherited channel access and live revocation after increasing a threshold. Frontend tests cover invalid age rejection before a registration request.

No new browser walkthrough or automated browser E2E is claimed for this milestone.

## Limits and next work

Age edits update the user before cleaning group membership, so authorization denies ineligible access even if cleanup is interrupted. Multi-collection writes are serialized in one server process, not transactionally atomic across crashes or multiple server instances. Existing approval recovery retains its documented limitations. Profile privacy beyond age, rejection history/reasons for membership requests, moderation/ban workflows, images, inherited themes and complete final demo evidence remain separate audit work.

## Manual demonstration

1. Register an adult test user with an age; verify that a fractional age is rejected.
2. Sign in as an assigned administrator, record their age on Groups, and set a group threshold.
3. Have a younger user request admission: it is refused. An eligible user can request, then await approval.
4. After approval, open any child channel without adding channel membership.
5. Raise the threshold above that member's age while retaining an eligible administrator: membership and active chat access are revoked.
