# YuxinChat — Phase 2 submission

Angular 22 + Express + MongoDB (official Node.js driver, no Mongoose).
MongoDB, Socket.IO text/image chat, avatars and administration workflows are implemented. Two-account image/chat browser E2E is available. Submission documentation is in Phase2.md; the Canvas hand-in is output/pdf/Phase2_Submission_s5415967.pdf. Use the phase2/mongodb branch.

## First setup

Use Node.js 22.13+ (this project has been tested with Node.js 24) and a running local MongoDB 8.0.

```sh
# Terminal 1: backend; run from repository root
cd server
npm ci
npm run migrate
npm start
```

The migration reads `server/data/*.json`, validates relationships, hashes legacy passwords, and imports into an empty `yuxinchat` database. Original JSON files remain unchanged. Repeating a completed migration is a no-op. An incomplete import is not overwritten: choose a fresh database and investigate the failure.

Optional: copy `server/.env.example` to `server/.env` to configure `MONGODB_URI`, `MONGODB_DB`, and `PORT`. Do not commit real credentials. To import another Phase 1 data directory, set `DATA_DIR` to its absolute path when running `npm run migrate`. Stop the old JSON server before importing its live data.

```sh
# Terminal 2: frontend; run from repository root
cd client
npm ci
npm start -- --poll 1000
```

Open http://localhost:4200. The API listens on 127.0.0.1:3000. Keep MongoDB and both application processes running. Do not start a second copy on the same port. The current frontend still expects API port 3000.

## MongoDB startup on this Mac

For a Homebrew service: `brew services start mongodb-community@8.0`.
Alternatively, run `mongod --dbpath /absolute/path/to/your/data-directory --bind_ip 127.0.0.1 --port 27017` in a separate terminal, using the same directory every time. A different data directory is a different database instance. Never run both on port 27017 at once.

Check the connection: `mongosh "mongodb://127.0.0.1:27017" --quiet --eval 'db.runCommand({ ping: 1 })'`.

## Test accounts after importing supplied fixtures

| Role | Username | Password |
|---|---|---|
| Super Admin | yuxin | yuxin666 |
| Group Admin | groupadmin | group123 |
| Standard User | user1 | user123 |

Users register themselves. Standard users request group membership and wait for approval. Eligible group members automatically access every channel in that group. Registration requires a self-reported age; existing accounts can enter their age on Groups. Restricted groups require an eligible recorded age. See [age rules and channel access](docs/Phase2-Age-and-Channel-Access.md).

## Tests

MongoDB must be running. Backend tests generate and remove a unique `yuxinchat_test_*` database; they never use the application database.

```sh
cd server
npm test
```

In `client`, run `npm test -- --watch=false` and `npm run build`.

## Chat

Sign in, open Channels, then Open chat on a channel you belong to. Use a second browser with another channel member to test live messages.

## Documentation

- [Current REST and Socket.IO contract](docs/Phase2-API.md)
- [Automated test inventory](docs/Phase2-Test-Inventory.md)
- [Repeatable browser E2E and screenshots](docs/Phase2-Browser-E2E.md)
- [Avatars and image messages](docs/Phase2-Images.md)
- [Super Admin audit log](docs/Phase2-Audit-Log.md)
- [Phase 2 implementation and API](Phase2.md)
- [Socket.IO events and demonstration](docs/Phase2-Sockets.md)
- [MongoDB milestone and demonstration](docs/Phase2-MongoDB.md)
- [Phase 1 corrections and original schedule](docs/修改说明与完成计划.md)
- [Original submitted Phase 1 design](phase1.md)

## Submission PDF

Use [Phase2_Submission_s5415967.pdf](output/pdf/Phase2_Submission_s5415967.pdf) for Canvas.
Following the teacher's format relayed on 30 September, it contains student/repository details,
the complete raw Phase2.md and referenced screenshots. Phase2.md is also embedded as an exact file attachment.
The full API, test inventory and revised storyboards stay in the linked repository documents.

Generate this version with `python3 scripts/build-submission-pdf.py` (ReportLab and pypdf required).
On non-macOS systems, set PDF_FONT_DIR to a folder containing Arial.ttf and Arial Bold.ttf.

The older 3813ICT_Phase2_Yuxin_Wang_s5415967.pdf is the detailed repository reference package;
Phase2-review-draft.pdf is an earlier review draft. Neither is the current Canvas hand-in.
Application code and test results are unchanged by this packaging update: the last full run was
24 September, with 55 backend tests, 42 frontend tests, 19 browser scenario checks and production build passing.
