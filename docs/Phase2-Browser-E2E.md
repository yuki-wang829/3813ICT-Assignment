# Repeatable browser E2E — 20 September 2026

`server/e2e/chat-browser.mjs` runs real Angular production pages, Express routes, MongoDB storage
and Socket.IO delivery in two independent browser contexts. It does not mock the application API.
The runner owns an ephemeral local port and a unique `yuxinchat_test_browser_*` database, imports
demo fixtures, and closes its browser/server and drops that database in `finally`. It never uses
the application's configured database name. Existing services on ports 3000/4200 are untouched.

## Running

Prerequisites: supported Node.js, local MongoDB running, client and server dependencies installed.
From the repository root:

```sh
npm --prefix client ci
npm --prefix server ci
npm --prefix client run build
```

Then install the isolated test browser and run from `server`:

```sh
cd server
npx playwright install chromium
npm run test:e2e
```

Alternatively, with Google Chrome already installed, use `BROWSER_CHANNEL=chrome npm run test:e2e`.
That is the command used for this verification. It launches a fresh headless browser, not the
user's personal Chrome profile. File uploads use Playwright's actual HTML file-input interface;
this verifies the app's upload handler and network roundtrip, not the operating system chooser UI.
The test serves built JavaScript with the API origin rewritten only in its HTTP responses.
Production source and the built files remain unchanged. Rebuild before testing changed frontend code.

## Observed results: 11 checks passed

| Check | Evidence |
|---|---|
| Independent user/admin login | Both use visible login forms and reach dashboard |
| Avatar file upload and persistence | Uploaded image decodes in profile before and after reload |
| Live roster | Both sessions see two participants |
| Image/caption/avatar delivery | Other browser renders the real image and sender avatar; MongoDB contains exactly one captioned message |
| History restoration | Receiver reload renders saved chat image |
| Invalid image feedback | Unsupported file displays format/size validation error |
| Upload recovery/removal | Valid replacement clears error; unsent attachment can be removed |
| Reverse realtime delivery | Administrator text arrives in the user's page |
| Narrow layout and keyboard send | 390×844, Enter sends; composer fits viewport; no horizontal overflow; channel switch hides prior channel history |
| Reduced viewport height | 390×550 composer remains within viewport with no horizontal page overflow |
| Browser exceptions | No uncaught JavaScript page errors |

Screenshots are generated under ignored `server/e2e-results/`. Selected evidence from this run:

![390-pixel chat layout](verification/mobile-chat.png)

![Desktop receiver](verification/desktop-chat.png)

The green rectangle is the deliberately generated test image, not a missing picture.
Visual inspection found that users without uploaded avatars previously appeared as small plain
initials. The shared MediaImage fallback now uses the same circular dimensions and brand colours
as avatar displays elsewhere.

Frontend unit tests: **38 passed**. Production build: **passed without budget warnings**.
Backend baseline remains **50 passed** from the previous milestone; unchanged backend unit suites
were not rerun in this milestone. These 11 checks are scenario assertions within one E2E runner,
not 11 independently isolated tests. Polling waits for actual UI state, not arbitrary fixed delays.

## Limits and remaining work

Headless desktop Chromium viewport resizing is not a physical-phone/virtual-keyboard test.
Full keyboard-only accessibility, large-data performance, browser-level moderation/revocation and
network reconnection still need further coverage. Existing HTTP/socket tests cover several of those
rules but do not replace browser evidence. Final specification/meeting reconciliation, complete API
and architecture documents, revised storyboards and PDF/Markdown submission packaging remain open.
