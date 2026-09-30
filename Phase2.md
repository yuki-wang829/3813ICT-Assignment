# 3813ICT Phase 2 - YuxinChat

**Name:** Yuxin Wang
**Student number:** s5415967
**Workshop:** Wednesday 3:00 PM
**GitHub:** https://github.com/yuki-wang829/3813ICT-Assignment
**Branch:** phase2/mongodb

## 1. Project overview and requirements

YuxinChat is a group chat website built with Angular, Node.js, Express, MongoDB and Socket.IO.
MongoDB stores the application data using the official Node.js driver. Mongoose is not used.

| Feature | How it works |
|---|---|
| Accounts | Users register their own accounts and sign in. New accounts are Standard Users. Passwords are hashed. |
| Group membership | A user sends a join request. An assigned group administrator approves it or rejects it with a reason. |
| Group creation and deletion | Requests are reviewed by Super Admin. An approved group belongs to its requester as group administrator. |
| Channels | Each channel belongs to one group through groupId. Eligible group members can use all its channels. Channel creation needs a different assigned administrator to approve it. |
| Group administration | Assigned administrators manage group details, age limits, colour and administrator assignments. At least one eligible administrator must remain. |
| Chat | Members send text and images in real time, see online members and load saved messages. |
| Profile | Users can update their display name, username, password, age and avatar. Email is read-only. |
| Reports | Reports need independent review. Group bans stop access to that group. System bans delete the account and block its email from registering again. |
| Audit | Super Admin can view and filter records of supported successful operations. |
| Validation | Forms show input errors. The server also checks input, identity and permissions. |

A global Group Admin or Super Admin role does not automatically give control of every group.
Group actions check the group's administrator list. Users cannot approve their own requests.
Age is self-reported. The application is intended to run as one local server.

## 2. Data structures

| Collection | Main data |
|---|---|
| users | Numeric id, username, displayName, email, password hash, role, age and avatarId |
| groups | Numeric id, name, description, minimumAge, themeColor, members, admins, bannedUsers and joinRequests |
| channels | Numeric id, groupId, name and description |
| messages | Message id, channelId, senderId, clientId, text, imageId and createdAt |
| media | Image id, ownerId, type, optional channelId and WebP image data |
| sessions | Hashed session token, userId and expiry time |
| requests | Request type, requester, group/target, details, status and review information |
| auditLogs | Operation type, actor, resource and time |
| bannedEmails / reservedUsernames | Blocked emails and previously used usernames |
| counters / migrations | Numeric ID counters and completed migration records |

channels.groupId refers to groups.id. messages.channelId refers to channels.id, and senderId
refers to users.id. Groups store member and administrator usernames. Images are referenced by
imageId or avatarId. Channel access comes from the parent group rather than a separate member list.
Unique indexes prevent duplicate accounts, names and repeated messages. Session records expire.
The old JSON files are only used to import starting data; runtime changes are stored in MongoDB.

## 3. Angular structure

| Page or shared code | Purpose |
|---|---|
| Login / Register | Sign-in and self-registration forms |
| Dashboard / Users | Summary page and Super Admin user directory |
| Groups / Channels | Membership requests, group management and channels under each group |
| Requests | Submit requests, view own history and review requests the account is allowed to handle |
| Profile / Audit | Own profile and avatar; Super Admin audit records |
| Chat | Conversation list, messages, online members, uploads and message input |
| auth.ts | SessionUser model, bearer-token interceptor and route guard |
| ChatService | Socket connection, message history, sending, retries and online state |
| MediaImage / BanList | Display protected images and paginated ban lists |
| Navbar / shared CSS | Account navigation and consistent page/button styles |

Routes are /login, /register, /dashboard, /users, /groups, /channels, /requests, /profile,
/audit and /chat/:id. Requests, Profile, Audit and Chat are lazy-loaded.
Components use HttpClient for API calls. The server checks permissions even when a route is guarded.

| Model | Main fields and use |
|---|---|
| SessionUser | id, username, displayName, email, role, age and avatarId; the signed-in account |
| ChatGroup / ChatChannel | Group details and member/admin lists; channel id, groupId and details |
| JoinRequest | requestId, username, status, requestedAt and review information; membership applications |
| WorkflowRequest | type, requester, details, groupId/targetId, status and decision; creation, deletion and reports |
| ChatMessage | id, channelId, senderId, clientId, text, imageId and createdAt; saved chat messages |
| OnlineMember | id, username, displayName, avatarId and isGroupAdmin; the online roster |
| Entry / Ban / Page | Audit entries, banned identities and paginated results with nextCursor |

These TypeScript interfaces describe API data; most are defined beside the component that uses them.
App contains the router outlet, and app.config.ts registers HttpClient and the interceptor.
ChatService uses signals for message and connection state and closes its socket when the component
is destroyed. MediaImage releases temporary image URLs after use.

## 4. Server API

The full [REST and Socket.IO documentation](docs/Phase2-API.md) is available in the repository.
It lists the endpoints, input, response, permissions and errors. Express handles accounts, groups,
requests, profiles and uploads. Socket.IO handles channel entry, message history, sending and presence.
Messages are saved before they are broadcast. A clientId prevents a retry from saving the same
message twice. Image bytes are uploaded through HTTP before the image ID is sent in chat.

## 5. Design

The [updated storyboards](docs/design/phase2-revised-storyboards.md) are in the repository.
[Desktop](docs/verification/desktop-chat.png) and [mobile](docs/verification/mobile-chat.png)
screenshots are included in the submission PDF. Original Phase 1 storyboards remain in docs/storyboards.
The chat page uses a channel list and message area on desktop. On mobile, it shows one pane at a time.
Forms have labels and feedback. Buttons and group cards share the same CSS. Pending requests stay
visible until reviewed, and rejected requests show a reason.

## 6. Testing

Backend tests use the Node.js test runner with a real, separate MongoDB test database.
Frontend tests use Vitest and mocked HTTP/socket responses. Browser tests use Playwright and Chrome
with separate account sessions. They cover successful actions, invalid input, permission failures,
message persistence, approvals, bans and responsive layouts.

The following checks passed on 24 September 2026. The linked inventory lists every automated
test and browser scenario with its source file.

| Test layer | Main checks | Result |
|---|---|---|
| Backend | Login, registration, group permissions, approvals, bans, profiles, media, sockets and persistence | 55 passed |
| Frontend | Forms, validation, HTTP errors, request state, chat retries, images and audit filters | 42 passed |
| Browser | Separate accounts, live text/images, saved history, responsive layout, approvals, bans and audit | 19 scenario checks passed |
| Build | Angular production compilation | Passed |

The full [automated test table](docs/Phase2-Test-Inventory.md) is available in the repository.
Browser scenarios are sequential checks in one runner, not separate unit tests.

Run these commands from the project folder with MongoDB running:

```sh
npm --prefix server test
npm --prefix client test -- --watch=false
npm --prefix client run build
BROWSER_CHANNEL=chrome npm --prefix server run test:e2e
```

## 7. Git and running the project

Development used the phase2/mongodb branch, with separate commits for features, fixes and tests.
Earlier work and Phase 1 designs remain in Git history. Use this branch for marking.

Follow README.md to install dependencies, start MongoDB, import starting data and run both servers.
The website uses localhost:4200 and the API uses localhost:3000.

Known limits: age is self-reported, group directories are not paginated, and unused images are not
automatically removed. Multi-collection changes are not transactions. Tests do not cover every
physical device or provide a full accessibility audit.
