# End-to-end tests

Playwright drives a real browser against the dev server (`npm run dev`),
so the whole stack is under test: the Express server, the React Router
app, the websocket live server, and the dev Postgres and Redis from
`npm run docker:up`.

```bash
npm run e2e      # headless; starts the dev server itself if none is running
npm run e2e:ui   # Playwright's UI mode for writing and debugging tests
```

Tests live in `e2e/`, configured by `playwright.config.ts`. Locally a dev
server you already have running is reused; in CI (`ci.yml`, job `e2e`)
Playwright starts its own after `npm run docker:up` — the same Docker
Compose services as local dev. The browser binaries are cached keyed on
the Playwright version, so Chromium is only downloaded again when
Playwright (and with it its pinned browser build) is upgraded.

## Layout

```
e2e/
  setup/     the Playwright setup project (auth.setup.ts)
  fixtures/  the base `test`, one `test` per domain and their page objects
  utils/     helpers that are not fixtures (test accounts, images)
  specs/     one spec per domain of the app
```

A spec covers one domain, not one feature: everything that happens in
the editor (documents, images, collaboration, sharing, deletion) lives
in `specs/editor.spec.ts`, each feature in a `test.describe` of its own,
and signing in and out in `specs/auth.spec.ts`. The settings dialog
and its account section are `specs/settings-overview.spec.ts`; a flow
with its own steps in there (the subscription, changing the email) is
a domain of its own, `specs/settings-<flow>.spec.ts`. A new test joins the spec and the
describe block of its domain; only a new domain starts a new spec.

Inside a describe block every test proves one scenario of the feature
and is named after it: `a document moved on leaves its old folder for
good`, not `folders`. A feature with several scenarios gets a test for
each, rather than one test that walks through all of them, so the
report says which part broke and a reader sees what is covered from
the names alone. Each test builds its own starting point (a fresh
`userA`, a document, a folder); when several tests share that setup, a
helper at the bottom of the spec (`createDocumentInFolder`,
`createTwoDocuments`) does it once.

## Authentication

The tests sign in through the real form, as test accounts
(`config.testAccounts`): any address at `pencilcase.test` signs in with
the code `000000` and is never mailed one. `signIn` in
`e2e/utils/sign-in.ts` fills in the address and the code and skips
the onboarding, and comes back to the sign-in page instead of the start
page, which would create a document for the user. Every test account
goes through the same OTP row, attempts and rate limit (three codes per
fifteen minutes) as a real address, so each user gets an address nobody
has used before (`createTestAccountEmail` in `e2e/utils/test-accounts.ts`).
Forms stay disabled until the page has hydrated (`ControlledForm`), and
Playwright waits for a field to be enabled before it fills it, so no
test has to wait for hydration itself.

`e2e/setup/auth.setup.ts` runs once as a Playwright "setup" project: it
signs a fresh test account in and saves the cookie to
`e2e/.auth/user.json` (gitignored), which every test then loads via
`storageState` — tests start signed in without repeating the sign-in.

## Fixtures and shared flows

Specs import `test` and `expect` from `e2e/fixtures/test.ts` instead of
`@playwright/test`. The base test is extended with signed in users:

- `user` — the storage-state user from the setup project above.
- `userA` / `userB` — test accounts signed in fresh for the test, each
  in a browser context of their own. Multi-user scenarios (sharing,
  live collaboration, revocation) put both into the same document
  without them sharing cookies, and a fresh user keeps sidebar
  assertions independent of documents left behind by earlier runs.
- `proUser` — a fresh test account on the paid plan, for what Pro
  unlocks (inviting to a folder). Its address is at
  `pro.pencilcase.test` (`config.testAccounts.proDomains`), where a new
  account starts with the subscription flag set, in dev and test only.
  It has no Creem subscription behind it, so the subscription settings
  are not for this user: the checkout spec pays for real.

Each user is an `AppUser` carrying one page object per part of the
app they use (`e2e/fixtures/app/`): `document` (creating, opening and
typing into a document), `sidebar` (the navigation, deleting and
restoring), `sharePanel` (the link switch and what it allows) and
`shareFolderDialog` (inviting to a folder and taking a member out). A
test with two users reads the same as one with a single user:
`userB.sidebar.documentInAllDocs(title)`. The page objects also carry
the synchronisation that keeps the live-server tests stable —
`document.create`/`document.open` wait for the websocket to deliver the
server-seeded heading before anyone types, and `sharePanel.share` waits
for the share action's round trip before the link is handed to the
other user (or their access is expected to be gone).

Every domain extends that test once more in `e2e/fixtures/<domain>/`
with the page objects of its own screens, the way Playwright's docs
build page object fixtures, and its spec imports `test` from there:

- `auth/test.ts` — `page` starts without a session, and `signInPage`,
  `otpPage`, `onboardingPage` and `documentPage` hand out one page
  object per screen of the sign-in, which `signIn` drives as well.
- `settings/test.ts` — `userA` also carries `settings` (the settings
  dialog) and `checkout` (Creem's hosted checkout).

The editor spec needs nothing past the app-wide page objects, so it
imports the base `e2e/fixtures/test.ts`. A page object only ever wraps
one screen or part of one; a new screen gets its own class next to its
domain's `test.ts`.

## The Creem checkout

`e2e/specs/settings-subscription.spec.ts` drives Creem's real test-mode
checkout: open the subscription settings from the sidebar, upgrade, pay with the
always-succeeding test card on their hosted page, follow the signed
redirect back into the settings, see pro switched on and the customer
portal open. That buys real end-to-end confidence at the
price of depending on Creem being up and their checkout page keeping
its shape — the card-form locators in `CreemCheckoutPage` are the one place to
adjust when it changes.

The paid spec needs `CREEM_API_KEY` (the playwright config loads
`.env`, so the same entry serves the dev server and the tests). A
local run without the key skips it; CI gets it as a repository secret
and fails loudly when the secret is missing, so the paid flow can
never fall out of CI unnoticed. Every run leaves a throwaway customer and subscription
behind in the test store. Webhook lifecycle behaviour (cancellations,
failed renewals, redeliveries) is deliberately not covered here —
Creem cannot deliver webhooks to localhost or a CI runner — and lives
in the service tests instead; see `docs/subscriptions.md`.

Subscription state sticks to the user, so the spec uses the fresh
`userA` fixture, never the shared storage-state `user`.
