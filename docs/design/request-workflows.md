# Request workflows — design before implementation, 20 September 2026

A dedicated Requests page provides submission forms, My requests, and Review queue.
Groups and Channels link to it instead of directly creating resources. Group deletion
links preselect the group and request type. Use the shared blue theme and stacked cards
on narrow screens. Each request shows type, target, requester, details, time and status.
Review cards provide Approve and a labelled rejection-reason field with Reject.

```text
Requests                         Groups | Channels | Refresh
[Submit a request: type, group (if relevant), details, Send]
[My requests: pending / processing / approved / rejected + reason]
[Review queue: complete details, Approve, reason + Reject]
```

Group creation: user submits name, description, minimum age, colour → Super Admin reviews
→ requester becomes first group member and administrator. Super Admin cannot propose or
self-approve. Group deletion: assigned group administrator requests → Super Admin reviews.
Channel creation: group member proposes → a different assigned group administrator reviews.
A sole administrator's own channel proposal therefore needs another assigned administrator.

Authoritative session identity; no client-supplied requester/approver accepted. No cancellation.
Rejections require a reason and remain in history. Pending duplicate requests are prevented.
Review permissions and requester eligibility are rechecked at decision time. Direct old
creation/deletion API routes are disabled. Use persisted operation identity to avoid duplicate
resources after an interrupted approval; single-process mutation queue remains the deployment
assumption. Group deletion removes child channels and revalidates active chat access.

This milestone covers three resource workflows. Membership-request historical migration,
age enforcement, theme inheritance, audit logs and full browser E2E remain separate work.
