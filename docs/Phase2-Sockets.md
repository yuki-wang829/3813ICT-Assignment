# Phase 2: text chat and history (11 September 2026)

## Implemented

Channels now have an Open chat link for members of both the channel and its parent group. `/chat/:id` lazily loads a dedicated Angular page. ChatService uses signals for messages, connection state and feedback, and disconnects when the page is destroyed. Content is rendered with Angular text interpolation, not HTML.

The server uses Socket.IO with the existing MongoDB sessions. Authentication occurs on connection and on each request. All recipients are rechecked before a live broadcast. Membership/session changes trigger revalidation, with a five-second periodic check as a fallback. This continues the single API process assumption documented in the MongoDB milestone.

Messages are saved before broadcast. The `messages` collection contains `_id`, channelId, clientId, senderId, username, displayName, text and createdAt. Sender identity comes from the server. Indexes: `{channelId:1,_id:-1}` for history and unique `{senderId:1,clientId:1}` for retry deduplication. Usernames and names are snapshots for history. Deleting a channel makes its history inaccessible but does not yet purge saved messages.

## Socket contract

Connect to `http://localhost:3000` using `auth: {token}`. All client events require an acknowledgement callback. Success uses `{ok:true,...}`; failure uses `{ok:false,code,message}`. The handshake reports connect_error for invalid sessions. Up to 30 acknowledged requests per socket per 10 seconds; maximum Socket.IO payload is 16 KiB.

| Event | Direction | Payload / response |
|---|---|---|
| channel:join | client → server | `{channelId:number}` → channel `{id,name,groupName}`, latest 50 messages, before cursor or null |
| channel:history | client → server | `{channelId,before?:24-character ObjectId}` → up to 50 messages in ascending ID order, next before cursor or null |
| message:send | client → server | `{channelId,clientId,text}` → saved message; requires current channel to be open |
| channel:leave | client → server | `{}` → leaves active channel |
| message:created | server → client | saved message `{id,channelId,clientId,senderId,username,displayName,text,createdAt}` |
| presence:changed | server → client | `{channelId,username,action:'joined' or 'left'}`; socket-level transient notification |
| access:revoked | server → client | `{message}`; clear visible history and disable sending |

Errors: UNAUTHORIZED, FORBIDDEN, INVALID, CONFLICT (retry ID reused with different content/channel), RATE_LIMIT, SERVER_ERROR.

Text: 1–2000 characters after blank validation; clientId: 16–64 ASCII letters/numbers/hyphens. Use `crypto.randomUUID()`. Retrying the same ID/content returns the existing message; live clients deduplicate by the saved message ID. Acknowledgement timeout is eight seconds. Text stays in the composer on failure; press Send again to retry. Unconfirmed drafts are not persisted across page refresh.

On reconnect the client reloads the latest 50 messages; older history is accessible via Load earlier messages. This is history resynchronization, not a promise of exactly-once network delivery. Presence is per browser connection and is not stored. Two tabs for one user can each generate notices.

## Demo

1. Sign in as yuxin, open Channels → general → Open chat.
2. In another browser/incognito session, sign in as user1 and open the same channel.
3. Send text both ways and observe the other window update without refresh.
4. Refresh and reopen the channel; messages remain.
5. Disconnect/reconnect the backend; status changes and history reloads.
6. Remove user1 from the channel as admin; user1 loses access. Requesting history or sending manually must also fail.

## Validation and scope

18 server tests cover the existing API and real two-client Socket.IO flows, saved sender identity, invalid handshake, access control, retry deduplication, input limits, pagination, reconnect and revocation. Four ChatService tests cover merging, retry IDs, access cleanup and failed pagination. Run `npm test` in server with MongoDB running, and `npm test -- --watch=false` in client.

Images, a full browser E2E suite, richer presence and final assignment documentation remain separate milestones. Group/channel admin permission policies still follow the earlier baseline until the briefing clarifications are fully reconciled.

References: [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees/), [connection middleware](https://socket.io/docs/v4/middlewares/).

## Recorded verification

18 backend tests and 19 frontend tests passed; production build passed. Browser walkthrough verified login, Channels → general → Open chat, sending one labeled demo message, clearing the composer, and recovering the message after page refresh. The two-user realtime and revocation scenarios were exercised by automated Socket.IO clients against an isolated MongoDB test database. Browser walkthrough is not a full automated browser E2E suite.

## Group-chat interface update

Chat now uses a full-height conversation layout: searchable channels grouped under their parent group, own messages on the right and other members on the left, local-date separators, and a bottom composer. Mobile shows either the conversation list or the active chat. Enter sends; Shift+Enter inserts a newline; IME composition is not submitted. Drafts are kept per channel while this page is open. Scrolling near the bottom follows new messages; reading earlier messages shows a New messages button instead. Loading earlier history preserves the scroll offset.

Route parameter changes are observed rather than read once. Switching channels clears old messages and ignores late asynchronous replies from the old connection. An added regression test checks this isolation. Frontend total: 20 passing tests; production build passed without budget warnings. Browser verification covered switching channels, left/right bubbles, mobile list navigation and Shift+Enter without sending the temporary draft.
