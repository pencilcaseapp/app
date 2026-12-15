# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Principles

- **Simplicity over complexity.** We are a small team and everyone has to
  maintain and understand this code. Favour the readable, obvious solution
  over the clever one. A simple ternary is fine, in JSX too. Once the
  conditions pile up (a ternary nested in another, a condition with
  several parts), an `if` with a named variable is easier to follow, even
  when it takes a few more lines. The same goes for an `await` wrapped in
  parentheses to reach into its result.
- **Thin loaders and actions.** Loaders and actions control the route and
  nothing more. Push business logic into `app/services/`, data access into
  `app/repos/` and third-party APIs into `app/clients/` (see **Layering**
  below).
- **Few comments.** Let the code explain itself; only comment genuinely
  complex business logic.
- **Pull requests and commits.** Follow the `pull-request` skill
  (`.claude/skills/pull-request/`) — Angular commit format and short,
  human-readable PR descriptions.

## Commands

```bash
npm run docker:up      # start Postgres (dev :5433, test :5434), Redis, S3 (:9090)
npm run dev            # dev server on http://localhost:3000 (runs migrations on boot)
npm run test           # vitest (watch mode); requires the test Postgres on :5434
npm run e2e            # Playwright e2e tests; needs the dev Postgres/Redis (docs/e2e.md)
npm run typecheck      # react-router typegen && tsc
npm run lint           # eslint
npm run storybook      # Storybook on :6006
npm run email          # React Email preview of app/emails on :3001
npm run build          # react-router build + esbuild bundle of server.ts -> server.js
```

Run a single test file or test name:

```bash
npx vitest run app/repos/document.test.ts -t 'creates an empty document'
```

Generate a migration after editing `app/db/schema.ts` (drizzle-kit is not wired to an npm script):

```bash
npx drizzle-kit generate
```

Migrations live in `drizzle/` and are applied automatically at server start
(`app/db/migrate.ts`) and before the test suite (`test/global-setup.ts`, which
drops and recreates the whole test schema first).

`.claude/launch.json` defines the `dev` (:3000) and `storybook` (:6006) servers,
so they can be started and previewed in a browser without a manual shell.

**Claude Code on the web.** The cloud container ships the Docker binaries but
starts no daemon, so `npm run docker:up` — and with it every test and e2e run —
fails there until something starts one. `.claude/hooks/session-start.sh` is a
`SessionStart` hook (registered in `.claude/settings.json`) that starts
`dockerd`, runs `npm install` and brings the compose stack up. It exits
immediately unless `CLAUDE_CODE_REMOTE` is `true`, so local dev is untouched.
Docker Hub rate limits anonymous pulls per IP and the cloud environment shares
its egress address, so the hook points the daemon at Google's pull-through
mirror in `/etc/docker/daemon.json`; without it `postgres:18` and
`redis:8-alpine` come back as `429 Too Many Requests`. If Docker looks broken
mid-session, re-run the hook rather than starting `dockerd` by hand —
`/var/log/dockerd.log` has the daemon output. The cloud container also
ships its own Chromium instead of the Playwright-pinned build, so run
the e2e tests there with
`PLAYWRIGHT_CHROMIUM_PATH=/opt/pw-browsers/chromium npm run e2e`
(the config picks the path up; everywhere else it stays unset). For the
specs that leave localhost (the Creem checkout), additionally set
`PLAYWRIGHT_CHROMIUM_PROXY=$HTTPS_PROXY` — the browser has to go
through the container's egress proxy, and the config's proxy arguments
also cap TLS at 1.2 because the relay cannot digest Chromium's TLS 1.3
client hello.

**Node.js version.** The latest LTS, pinned exactly in `.nvmrc` (nvm and
fnm locally, `setup-node` in CI and CD) and in `engines.node` (what Clever
Cloud deploys: it deletes `.nvmrc`, and a `CC_NODE_VERSION` in its console
would override `engines`). Change both together, with the esbuild
`--target` of `build:server`. Every Monday `update-node.yml` runs
`.github/scripts/update-node.mjs` and opens a PR when a newer LTS is out,
moving `@types/node` along on a new major (Dependabot ignores its majors).
CI doesn't start on a PR opened by a workflow: close and reopen it.

CI (`.github/workflows/ci.yml`) runs lint, test, e2e, typecheck, build, and
build-storybook; the test and e2e jobs start their databases with the same
`npm run docker:up` as local dev. Pushing to `main` deploys to production via
`.github/workflows/cd.yml`.

## Architecture

React Router 7 (framework mode, SSR) on a custom Express server, Postgres via
Drizzle ORM, real-time collaborative editing with Lexical + Yjs + Hocuspocus.

**Server entry — `server.ts`.** One `node:http` server hosts both the React
Router request handler and the WebSocket upgrade. In prod it serves the built
client and attaches `createLiveServer`; in dev it runs Vite in middleware mode
and lazily `ssrLoadModule`s `app/live/index.ts` on upgrade so the live server
hot-reloads too. Not run through Vite's own dev server — start it with
`npm run dev`, not `vite`.

**Config — `app/config/`.** `getConfig()` switches on `process.env.ENV`
(`development` | `test` | `prod`, defaulting to test; `npm start` sets `prod`
itself) and returns a fully typed `Config`. DB URLs, secrets, ports, and cookie flags all come from here; do not
read `process.env` directly outside `app/config/`. Dev and test point at the two
different Docker Postgres ports.

**Collaboration — `app/live/index.ts`.** A Hocuspocus server behind a `crossws`
adapter. Its `Database` extension is the persistence bridge: `fetch` loads
`documents.content` (a `bytea` Yjs update) or seeds a fresh doc via
`createInitialDocumentContent()`, and `store` writes the Yjs state back along
with a title extracted from the Y.Doc (`extractTitleFromYDoc`). The document
title is therefore derived from the first heading of the editor content, not
edited directly — client side the same extraction runs through
`useExtractDocumentTitle` and the `DocumentTitleProvider` context so the sidebar
and `<title>` stay live. The store sits behind Hocuspocus' debounce while the
sidebar loader re-runs on every navigation, so the list would show a document
retitled a moment ago with its old title as soon as another one is opened:
`useLiveTitles` (`app/hooks/use-live-titles.ts`) keeps the title the editor
reported for a document until the loader lists a label other than the one it
listed when the title was reported. `app/utils/headless.ts` uses a headless
Lexical editor to produce valid Yjs updates on the server.

**Server-rendered preview — `app/utils/document-preview.ts`.** The editor
is client only and its content arrives over the websocket, so the doc
loader hands along a `preview`: the last stored `documents.content` drawn
to HTML by a Lexical editor on a happy-dom root (`withDOM`), through the
editor's own DOM rendering rather than Lexical's HTML export, so markup and
classes match. Images, which React draws, come from `ImageNode.exportDOM`,
which draws what `ImageView` does (ours only, `parseAssetSrc`) but decodes
before the page paints, or the image would blink on every reload. With a
CDN the preview's images point at their signed URL (the original source
stays in `data-src`), which saves the redirect on the first paint, and
the first `PREVIEW_EAGER_IMAGES` of them load eagerly. The doc loader
hands the same URLs to the editor as `assetUrls` (`AssetUrlsContext`),
so `ImageView` shows what the preview already loaded; the editor keeps
the ones it mounted with, and an image whose URL has expired falls back
to its own `src`, the redirect. The editor's preview takes over the
elements of the server's (`adoptServerPreview`) instead of drawing its
own, because Safari leaves a new image element empty for a moment even
when it has the image. `EditorPreview` (`app/ui/editor/editor-preview.tsx`)
is the server render (topbar plus content; the formatting buttons are
`EditorToolbar`, drawn without handlers and shown from `lg` by CSS), and `EditorPluginRichText`
keeps showing the same content, with the editor hidden behind it, until
the first sync (`CollaborativeEditor`'s `hasSynced`), so nobody edits
before the live document is there, and a moment longer while
`useLiveImagesReady` has the editor decode the images the preview shows
(a second at most): Safari only loads a lazy image once it is shown, so
the swap would blank every image. The preview carries
`contenteditable="false"` because `editor.css` selects on
`[contenteditable]`; tests find the editor itself by `[data-lexical-editor]`.
A document nobody has written in yet previews the empty heading the live
server seeds it with (`createInitialDocumentContent`), so a new document
shows its placeholder from the first paint instead of drawing it once the
socket syncs. The content is written by whoever may edit, not necessarily
with our editor, and Lexical builds elements from node properties that
arrive over Yjs unchecked (a heading's tag, a text's style), so
`keepEditorMarkupOnly` fails the preview on any element the editor never
draws and drops attributes and styles Lexical does not set: a new node
type or attribute has to join its lists. The Y.Doc only ever comes
from the socket — never seed it from the preview, which would duplicate
the content on sync.

**Scaling out — `app/live/redis.ts`, `docs/scaling.md`.** A Y.Doc lives in the
process that loaded it, so every instance past the first needs
`@hocuspocus/extension-redis` to fan updates and awareness out to the others,
answer a cold load with a peer's in-memory state, and lock the document before
the `Database` extension writes it. It is a transport, not a store — Postgres
stays the only persistence. `config.live.redis` is optional and leaving it out
(the test environment) runs the live server on its own. `config.instanceId` is what
the extension tags its messages with to filter its own back out, so it has to
be unique per process. `stopLiveServer` drains on `SIGTERM`: a deployment would
otherwise drop everything still sitting behind the store debounce. Read
`docs/scaling.md` before touching any of this — it covers what a managed Redis
has to support (Pub/Sub and `EVAL`, which several Redis-compatible stores skip)
and why sticky sessions stay off.

**Background jobs — `app/jobs/`, `docs/jobs.md`.** BullMQ on the same Redis
server as the live fan-out, under its own config (`config.jobs.redis`) and
key prefix (`pencil-case:jobs`). A job is a `JobDefinition` (unique name,
UTC cron `schedule`, `run`) in `app/jobs/definitions/`, registered in
`app/jobs/definitions/index.ts`; `server.ts` calls `startJobs()` on boot,
which upserts the schedulers and starts the worker in-process, and
`stopJobs()` on `SIGTERM` so a running job finishes before the instance
goes away. A service hands work off with `enqueueJob(name, data)`
(`app/jobs/queue.ts`) to an `OnDemandJobDefinition`, typed by
`OnDemandJobs` in `app/jobs/job.ts` and registered in
`onDemandJobDefinitions`. Leaving `jobs.redis` out of the config (test) disables jobs;
tests call `run` directly. Bull Board is mounted at `/dev/bullmq` in
development only. Keep `run` idempotent — the queue retries three times
with backoff, an on-demand job ten times (about four hours).

**Live authorisation — `app/live/connections.ts`.** The upgrade request never
passes through the route middleware, so `onConnect` resolves the session from
the cookie itself (`getAuthUserByCookie`) and asks `getLiveAccess`; throwing
there rejects that one document, not the whole socket, which is shared between
all documents a client has open. A document name that is not lower case is
rejected too: Postgres reads it as the same id while Hocuspocus would load a
second copy that no revocation reaches (the doc route redirects such a URL). Unsharing calls `closeDocumentConnections`,
which closes the live connections of everybody but the owner, so access is
revoked immediately instead of at the next request. The client turns that into
the permission denied screen via `useAccessRevoked` → `revalidate()`; the
hook also drops the provider from the shared socket right there, without
the close `detach` would send, because the server queues a close for a
connection it no longer has as the first message of the next connection to
that document — and closes that one with it. The two
sides find each other through `globalThis`: `server.ts` and the routes are
separate bundles in prod, so importing the instance would give each of them
their own. Closing is per process, and the Redis extension does not propagate
it, so `registerRevocationChannel` publishes the revocation on its own channel
and every instance closes the connections it holds; the publisher closes its
own straight away, and the echo of its own message is a no-op.

**Subscriptions — `app/services/subscription.ts`, `docs/subscriptions.md`.**
The pro subscription is sold through Creem (merchant of record): the
subscription section of the settings dialog
(`/doc/:id/settings/subscription`) shows the upgrade offer or the
running subscription; its upgrade button links to `/doc/:id/checkout`,
which starts their hosted checkout with the section's URL as the
success URL, and the section's loader verifies the signed redirect
Creem comes back with, `/upgrade` redirects into the
section over the latest document (emails link there), `/checkout`
starts the checkout over it (the website's Buy button links there),
`/webhooks/creem` keeps the `subscriptions` table in sync (events
recorded in `creem_webhook_events` for idempotency, deleted after 30
days by the `clean-up-old-creem-webhook-events` job), and
`/billing-portal` opens Creem's self-service portal. Access control is
only ever `users.has_subscription`, recomputed from the stored statuses
on every sync. `app/clients/creem.ts` wraps the official `creem` SDK;
`config.creem` switches between test and live mode. The e2e tests
drive Creem's real test-mode checkout and skip without
`CREEM_API_KEY`. Read
`docs/subscriptions.md` before touching webhook handling or the emails
around it — it also spells out which emails Creem sends for us. The
native apps sell nothing: no offer, price, checkout or billing link
inside them (`isNativeApp` from the loaders, `docs/native-apps.md`), so
neither store takes a cut.

**Auth.** Passwordless magic code. `app/services/auth.ts` owns the flow
(argon2-hashed OTP → cookie session with a sha256-hashed token stored in
`sessions`); `app/repos/` holds the raw queries. Two React Router middlewares in
`app/middleware/auth.ts`: `sessionMiddleware` (registered globally in
`app/root.tsx`) populates `optionalUserSessionContext` and, when a session was
refreshed, a `set-cookie` header context that `root.tsx`'s loader commits;
`authMiddleware` is opted into per route and redirects to `/signin?returnUrl=…`,
setting the non-optional `userSessionContext`. Loaders read the user from
`context.get(...)`, never by re-parsing the request.

**Test accounts — `config.testAccounts`.** Some addresses sign in with a
fixed code and are never mailed one (`initMagicCode`); the code still goes
through the OTP row, its attempts and the rate limit. In dev and test that
is any address at `pencilcase.test` with the code `000000`: sign in as one
to look at pages behind a session in the dev server (vary the address, the
rate limit of three codes per fifteen minutes applies to these too). An
address at `pro.pencilcase.test` (`proDomains`) also starts on the paid
plan, without a subscription behind it, which the e2e tests use. Prod
reads the app store reviewers' addresses and their code from
`TEST_ACCOUNT_EMAILS` (comma separated) and `TEST_ACCOUNT_CODE`, so the
repository never shows them; without the first, prod has none.

**Contact form — `app/routes/contact.ts`.** The website's contact form
posts from the visitor's browser to `POST /contact`, which mails the
message to our inbox (`submitContactForm` in `app/services/contact.ts`,
which also holds the spam check; reply-to the sender). It lives
here rather than on the website so the app's Bunny Shield rate limits it
per visitor. No session or CSRF token is involved; the answer carries a
CORS header for `config.websiteUrl` only, which is also why `server.ts`
turns Vite's own CORS off in dev (it would double the header). The
website's cancel and withdraw forms (§ 312k and § 356a BGB) post to the
same route with `form` set to `cancellation` or `withdrawal`: the customer gets the confirmation both laws ask
for, with the time it reached us, and our inbox a copy to carry it out by
hand in Creem. Nothing is stored and nobody signs in.

**Changing the e-mail — `app/services/email-change.ts`.** The address is
the only credential, so it changes through a verified two-step flow
stacked on the account section (`/doc/:id/settings/account/email`, then
`…/email/:requestId`): `initEmailChange` refuses the current address and
one another account has, rate limits on `email_change_requests` by user
*and* by canonical target mailbox (three per fifteen minutes, so no
account can flood an address), expires the user's earlier requests and
sends the code to the new address; `verifyEmailChange` only accepts a
request of the session's user, burns attempts like the sign-in OTP (five,
then the request expires), checks the address is still free and only then
writes `users.email`, in one transaction with `signOutOtherSessions`, so
whoever could sign in through the old mailbox loses their sessions while
the one doing the change keeps theirs. Requests expire after fifteen minutes and the
`clean-up-expired-email-change-requests` job deletes them a day later,
like the OTPs. The success toast travels back to the account section
through `SearchParamToast`.

**Emails — `app/emails/`.** Transactional emails are React Email components.
`app/services/email-templates.tsx` picks the template and subject,
`app/services/email.ts` renders it to HTML *and* plain text and hands both to
Lettermint (`app/clients/lettermint.ts`). `app/emails/templates/` holds one
template per file (the only directory the preview server reads) and
`app/emails/ui/` the shared email UI.
Only the sign-in and e-mail change codes are sent in the request, and a
failed send there returns `EmailFailed` for the route to show "Please try
again later". Every other e-mail goes through `queueEmail`, which logs it
as `queued` and hands it to the `send-email` job, so a Lettermint outage
only delays it.
Every send is logged in `email_logs` and claimed by an idempotency key first
(`<template>:<scope>` from `app/constants/email.ts`), so the same e-mail never
goes out twice; the key also rides along to Lettermint. Rows are kept for a
year, then the `clean-up-old-email-logs` job deletes them. Delivery events are
deliberately not consumed — `docs/emails.md` has the scopes, the states a log
row moves through, and why there is no Lettermint webhook.
Templates are styled with the same `pca-*` Tailwind classes as the app:
`Layout` wraps them in `<Tailwind>` with the `@theme` block from
`app/emails/theme.ts`, which repeats the palette because the two Tailwind
pipelines cannot share `app/app.css` — `theme.test.ts` fails when they drift.
`pixelBasedPreset` is not optional; without it sizes render in `rem`. Preview
with `npm run email`. Email components snapshot the *inlined* CSS through
`renderEmail` (`app/emails/testing.tsx`), which is what pins the Tailwind
pipeline across React Email upgrades. The OTP template's copy is load bearing
for iOS one-time-code detection — read `docs/emails.md` before rewording it.

**Assets — `app/services/document.ts`.** Files people add to a document
(images, for now) live in S3-compatible object storage: a Bunny storage
zone (Frankfurt, S3 compatibility on, reached through
`app/clients/storage.ts`) in prod (`STORAGE_ZONE`,
`STORAGE_PASSWORD`), the `s3` container from `docker-compose.yml`
(adobe/s3mock, one bucket per environment) everywhere else, including
the tests, which hit it for real like Postgres. The editor posts an
image to `/doc/:id/assets` (whoever may edit, signed in or through the
link); `processImage` (`app/utils/image.ts`) reads the type from the
bytes (JPEG, PNG, WebP, GIF, AVIF — never SVG), turns it upright, drops
the metadata, scales it to `MAX_IMAGE_WIDTH` and stores WebP, never the
upload itself: lossless for a PNG (mostly screenshots, whose text a lossy
encoder smears) unless that runs past a megabyte, lossy otherwise. A `document_assets` row belongs to the document, not the
uploader (a file that belongs to a user, like an avatar, would get its
own table). The bucket stays private: `/doc/:id/assets/:assetId` checks
that the asset is that document's and access with `getLiveAccess`, the
same rules as the document. In prod it then redirects to a URL on the
Bunny pull zone in front of the storage zone (`STORAGE_CDN_URL`), signed
with the zone's token authentication key (`STORAGE_CDN_TOKEN_KEY`,
`signBunnyUrl`), so the bytes come from Bunny's edge cache and never pass
through the app. `signAssetUrl` hands out one URL per five-minute window,
valid until the end of the next one, and the redirect may be cached until
the current window ends: everybody gets the same URL for a while, so the
browser and the edge keep their copies, and unsharing a document takes its
images along within ten minutes. Without `storage.cdn` (dev and test) the
route streams the object itself. Soft delete leaves them alone (the Deleted view and a
restore still need them); `purgeDeletedDocuments` locks a batch of
documents, deletes their rows and only then their objects, right before
the commit, so a failure in either rolls the rows back for the next run. In the editor an image is an
`ImageNode` (`app/ui/editor/nodes/`), a block of its own.
`EditorPluginImages` answers `DRAG_DROP_PASTE` by uploading first
(`useUploadImage`, which also owns the toasts) and inserting after: a
node waiting on its upload would be in the shared document, and undoing
the moment it finished would leave everybody an empty image. The image
button of the top bar and of the slash menu dispatches
`PICK_IMAGES_COMMAND`, which clicks the plugin's hidden file input and
inserts the same way; it has to run inside the click or key press, or
the browser keeps the picker shut. `EditorPluginImageDrag` moves an image
by native drag and drop (desktop): it marks the gap it would land in
with a bar and moves the node in one update on drop. Before
posting, `shrinkImage` (`app/utils/shrink-image.ts`) scales a photo down
to `MAX_IMAGE_WIDTH` in the browser (not a PNG or GIF), which cuts the upload to a fraction;
it is only a speed-up, the server processes whatever arrives the same way.
Nodes come from other people through Yjs and pastes, so `ImageView` only loads
`/doc/:id/assets/…` sources (`parseAssetSrc`) and nothing else. Content
pasted from another document carries that document's images, so the
plugin holds the paste back until `useCopyImage` has copied each of them
into this one (`POST /doc/:id/assets/copies`, `copyImage`): otherwise the
image would stay the other document's, broken for whoever cannot open it
and gone when it is purged. An image that cannot be copied is left out. The node's constructor needs
defaults — the Yjs binding builds every node type without arguments to
learn its properties, and throws on sync if that fails.

**Presence — `app/utils/presence.ts`.** The avatars next to the Share button
are the other people in the document, read from the Yjs awareness the
Hocuspocus server broadcasts on every join and drops on every leave
(`useCollaborators`). Lexical writes `name` and `color` into awareness for its
remote cursors, so identity is handed to `CollaborationPlugin` as
`username`/`cursorColor` and read back out of awareness — one source for both
the cursors and the avatars. A signed in user gets their name (or their email
when they have none) and a colour hashed from their user id; a signed out
visitor gets a name from `ANONYMOUS_NAMES` hashed from a guest id kept in
`localStorage` (`app/utils/guest-id.ts`), which is what makes both stable
across rejoins. That same id rides along in awareness as `awarenessData`
(`PresenceAwarenessData`), which Lexical preserves through its own updates, so
the list holds one entry per person rather than per connection: the local
connection is dropped by client id and the remaining ones are deduplicated by
presence id, which keeps your own second tab out without merging two guests who
happened to draw the same animal. Pass that object to `CollaborationPlugin` as
a stable reference — it is one of the plugin's effect dependencies. Colours
come from `PRESENCE_COLORS`, all of which clear 4.5:1 against the white initial
and 3:1 against either page background. Awareness is written by the other
clients, so `getRemoteCollaborators` treats it as untrusted input: names are
clamped to `MAX_PRESENCE_NAME_LENGTH` (Lexical draws the cursor label
`nowrap`, so an unbounded one stripes across the document) and anything
outside the palette falls back to a hashed colour. That bounds the damage to
misrepresenting yourself; a name is still free text, which only server-side
identity would fix. The look of the remote cursors is Lexical's own
`theme.collaboration` (`app/ui/editor/editor-theme.ts` → the
`editor-collab-*` rules in `editor.css`), which hands each element the
person's colour as `--lexical-cursor-color` and leaves the positioning to the
plugin. The selections are drawn as CSS Custom Highlights rather than one
span per line rect — the rect path drops lines it reads as spanning the whole
editor — which the plugin asks for per cursor the first time it draws it.
It redraws from two places, so both have to opt in: the `selectionHighlight`
prop covers awareness updates and `syncCursorPositionsFn` covers Yjs document
changes; drop either and a cursor first drawn by that path keeps the rect
rendering for good. An empty line is the one caret the plugin cannot place:
the collapsed range it measures reports nothing there and the caret lands in
the top left corner of the page until the first character is typed, so
`useRemoteCursorPositions` (`app/hooks/use-remote-cursor-positions.ts`) puts
it on the last line box of the selection range instead. Only one of the two
redraw paths can be replaced, so it corrects the carets from a
`MutationObserver` on the cursors container, which sees the inline styles
either path writes. The one thing the plugin does not do is keep a name tag on
screen, so
`useCursorNameBounds` measures the tags it drew and nudges them sideways with
a `transform` — the only property those rules leave alone.

**Daily stats — `app/repos/daily-stat.ts`.** Rows are hard deleted, so
`daily_stats` keeps the only history: per UTC day, how many accounts,
documents and folders were created and deleted, as plain counts with
nothing that points at a person or a document. The services count the event where it
happens (`incrementDailyStat`), in one `transaction` (`app/db`) with the
write, and the repos only take that transaction: `auth.ts` when
`getOrCreateUserByEmail` reports it inserted the row (`xmax = 0`), and
`document.ts` in `createDocument` and `purgeDeletedDocuments`, so a
document counts as deleted when it is purged, not when it is soft
deleted. `createFolder` and `deleteFolder` count folders the same
way. `purgeDeletedAccounts` (`account.ts`) counts `accountsDeleted`
along with the documents and folders it purges.

**Who may open a document — `documents.link_shared`,
`document_collaborators.source`.** Access comes from two independent
places, and the schema says which is which. `documents.link_shared` means
the document is published to anyone with the link and `documents.link_access`
is what that link allows; neither says anything about the people invited by
e-mail, who keep their access whether the link is on or off (the column was
called `shared`, which read as "somebody else can see this" and was the
reason for the rename). A `document_collaborators` row carries `source`,
`link` or `invite`, so the two kinds are told apart by a column rather than
by which of `email` and `access` happen to be set, and three check
constraints hold each kind to its shape. Every query that means one kind
filters on `source`; nothing reads emptiness as meaning. Everybody who
is signed in and may open a document gets Share in the top bar. Only
whom the document belongs to changes anything there: for the others
`SharePanel` is `readOnly`, with the switch disabled, what the link and
each person may do as plain copy and no invite form. The people with
access start with the owners (`openDocument`'s `owners`): the members
of the document's folder and whoever is invited to it (`pending`, with
the Invited badge), or the account behind it. The people invited
by e-mail see that list too. Whoever came in through the link does not:
the service names them no owners and the doc loader hands them no
invited people. A signed out visitor gets no panel.

**Folders — `folder_members`.** A folder belongs to its members, who all
own it alike, and so does every document filed in it: `isOwnedBy` (in
the document repo for queries, in the service for a loaded document)
is true for whoever created a document and for every member of its
folder. A folder of one's own is a folder with one member.
`documents.user_id` stays who created the document, which is what the
free plan counts, but only outside a folder others are in too: the
documents of a shared folder count toward nobody's five and the folder
toward nobody's two (`countOwnedDocuments`, `countOwnFolders`), so a
free account at its limit still creates documents in a shared folder.
Every member renames the folder, creates documents in
it and deletes any of them (`softDeleteDocument`), and their row menu
is the owner's. A deleted document stays filed in its folder, so it
shows in every member's Deleted and any of them restores it, back into
the folder. Each of them moves a document as well (`moveDocument`). A
folder somebody else is a member of is `isShared`: the row menu
asks before a document moves into one (`MoveDocumentDialog`), because
it then belongs to everyone in it. The folder switch and Move to draw
it with the `shared-space` icon, and already from the first invite
(`hasInvites`, `getFolderIcon`), before anybody joined. Whoever takes a document out of a
folder becomes its `documents.user_id` and the only one it belongs to,
and the others' live connections close. A member leaves a folder
others are in too (`/folders/:id/leave`). The folder menu calls that
Delete folder like any other, and its dialog says that the folder
stays for the others. The same `removeFolderMember` lets every member
take any other out:
their live connections to the folder's documents close, their pins on
them go, and the documents that point at their account pass to whoever
has been in the folder longest, so they stay for the others. Only its
last member deletes a folder. Deleting an account leaves every folder
others are in too (`leaveSharedFolders`), for good: signing in again
restores the account, not its place in them. Sharing goes by `isOwnedBy`
too: every member turns a document's link on, sets what it allows and
invites or removes people.

**Sharing a folder — `app/components/share-folder-dialog/`.** Share in
the folder menu opens the dialog with the folder's people
(`/folders/:id/people`, `listFolderPeople`). They load when the menu
opens and the dialog opens once it has them, so it never opens empty
and jumps when they arrive. An
invite works like the one to a document: a `folder_members` row with
the `email` and no `user_id`, so every query that means members leaves
it out, and the `folder-invite` e-mail with the row's id as its scope.
`inviteToFolder` shares `checkInvite` with `inviteCollaborator`: the
paid plan, not one's own address, and one daily limit for both kinds.
The e-mail and the dialog's link point at `/folder/:id`, which asks for
sign-in and makes whoever is signed in with the invited address a
member (`acceptFolderInvite` stamps `user_id` and `accepted_at`), then
opens a document with the folder shown. Whoever came in through an
invite counts as a member from `accepted_at`, which is what "longest in
the folder" goes by. Every member takes a member or an invite out from
its row (`removeFolderPerson`, by the id of the row), on any plan: an
invite at once, a member after `RemoveFolderPersonDialog` asked, who
then gets the `folder-removal` e-mail. The
menu item is Remove access on every row, as in the share panel. On
one's own row, while others are in the folder, it leaves the folder,
after the folder menu's confirmation stacked on the dialog, which
says Remove access there too. Only inviting needs the paid plan, so on
the free plan the dialog has no form and shows the upgrade teaser
below the people, where the share
panel has it. The native apps show neither.
The purge of an account takes back the invites its address never
accepted.

**Inviting by e-mail — `app/services/document.ts`.** The share
panel's invite form (`app/components/share-panel/invite-form.tsx`, the
paid plan only) posts to the doc route's action, which is why the link
switch posts to `/doc/:id/share` instead. An invite is a
`document_collaborators` row with `source` `invite`, its `email` and
`access` set, linked to the `user_id` the address belongs to as soon as
there is one, and pending (the "Invited" badge) until `accepted_at` is
stamped, which `openDocument` does when the invited address opens the
document (`acceptInvite`); a `link` row is somebody who came in through
the link and is not listed in the panel.
An invited person gets the access the owner set for them whatever the
link allows; everybody else needs the link. Every invite is an e-mail to
an address the owner typed, so `inviteCollaborator` caps the invites one
account may send in a day (`DOCUMENT_INVITE_LIMIT` in
`app/constants/document.ts`) and counts them from `email_logs` rather
than `document_collaborators`, because removing an invite deletes its
row. Changing or removing that
access (`/doc/:id/collaborators/:collaboratorId/access` and `/remove`,
hard delete) closes only that person's live connections through
`closeDocumentConnections({ userId })`, and the doc route remounts the
editor after every close the server made (`reconnects` in its `key`), so
a person whose access changed reconnects with it — including when the
loader's `readOnly` did not change, which would otherwise leave them
detached. `docs/emails.md` covers the e-mail.

**Reporting a document — `app/services/document.ts`.** The app stores
treat shared documents as user generated content (Apple 1.2, Google
Play's UGC policy), so everybody but the owner gets Report in the
document's row menu in the sidebar
(`app/components/report-document-dialog/`), stacked on the menu's sheet
on mobile like Delete. Its form (a native select
for the reason, checked by the zod schema) posts a reason and optional
details to `/doc/:id/report`; `reportDocument` checks the reporter may
open the document and does not own it, caps reports per account
(`DOCUMENT_REPORT_LIMIT`), records the report in `document_reports` and
e-mails it to our inbox, keyed by the row, with the reporter as
reply-to. Both of the row's references are set null rather than
blocking the purge of the document or the account, and the
`clean-up-old-document-reports` job deletes reports after
`DOCUMENT_REPORT_RETENTION_DAYS`. A signed out visitor has no sidebar
and signs in first: opening the document then lists it under Shared
with you.

**Deletion — `app/services/document.ts`.** Documents are soft deleted:
`deleteDocument` stamps `documents.deleted_at` and turns the link off in the
same owner-scoped update (`softDeleteDocument`), then drops the `link`
collaborators and closes every live
connection, so the document vanishes for everybody else at once; the
people invited by e-mail keep their rows and come back with the document. A deleted document is not found for anyone but
its owner, who can still open it read-only: `openDocument` reports it as
`deleted`, the doc route then shows a notice above the content and drops
the share panel, and `getLiveAccess` hands the live server a read-only
connection (Hocuspocus drops that connection's own updates). Deleting or
restoring changes the editor's `key`, so it reconnects with the new access,
and both close the document's connections server side, which
`useAccessRevoked` answers by letting go of the provider on the spot (see
its comment for why the unmount must not send a close of its own).
`restoreDocument` clears the stamp but leaves sharing off — the owner shares
again on purpose, and `setDocumentShared` refuses a deleted document.
Neither delete nor restore touches `updatedAt`, and neither does sharing or
unsharing: nothing was edited, so a restored document lands back where it
was in the navigation and sharing one leaves it where it is. The sidebar
posts to the resource routes `/doc/:id/delete` (from
`DeleteDocumentDialog`'s fetcher form, which then sends whoever deleted
the open document to the start page and with it the most recently edited
one of the folder the tab shows) and `/doc/:id/restore` (the row menu of the Deleted group, whose
rows link to the read-only view). The
`purge-deleted-documents` job hard deletes rows past
`DELETED_DOCUMENT_RETENTION_DAYS` (`app/constants/document.ts`, also the
number the dialog and the notice quote) every night. Somebody the
document is shared with gets the same Delete in its row menu, but it posts
to `/doc/:id/leave` (`leaveDocument`), which only removes their own
`document_collaborators` rows: the document leaves their navigation and the
owner's share panel and stays as it is for everybody else, with no way back
but the link or a new invite. Opening a shared document connects the viewer
again, so the doc route's `shouldRevalidate` skips the reload after leaving
the open one.

**Account deletion — `app/services/account.ts`.** The danger zone of the
account section opens `DeleteAccountDialog`, which posts to
`/account/delete` as a document request (the deletion closes the live
connection behind the dialog, and the revalidation that sets off would
beat a fetcher's redirect). `deleteAccount` cancels every renewing
Creem subscription at period end first and refuses to go on if Creem
fails, then stamps `users.deleted_at` and expires every session in one
transaction, closes the live connections and queues the confirmation
e-mail (`send-account-deleted-email`, an on-demand job, so a send that
fails is retried with backoff). The transaction also takes the account
out of the folders it shares with others, whose documents stay theirs
(see **Folders**). The
documents of a deleted account are gone for everybody (`isGone` reads
the owner's `deletedAt` through the user repo, and the service's
`getDocumentList` leaves them out, so the document repo never joins `users`) but nothing
is removed: signing in again with the same address clears the stamp in
`verifyMagicCode` and the user lands with a welcome back toast.
`purge-deleted-accounts` removes accounts past
`DELETED_ACCOUNT_RETENTION_DAYS`, one transaction each, with every row
tied to them (documents, images and their files, collaborators and
invites, sessions, codes, email change requests, email logs,
subscriptions, the folders only they are in); reports keep their row
with the reporter set null. A folder the account created and others
still have passes its `folders.user_id` on to whoever has been in it
longest (`reassignCreatedFolders`), or the reference would block the
purge. Anything new that stores data about a user
joins that purge.

**Sidebar ordering — `app/layouts/editor.tsx`.** `getDocumentList` sorts by
`updatedAt`, and the live server bumps it on every persist, so the raw loader
order would reshuffle the navigation on each revalidation. `useStableOrder`
(`app/hooks/use-stable-order.ts`) therefore freezes the order for as long as the
layout stays mounted — items still come from the loader (titles stay fresh),
only their positions are remembered; an unseen item slots in below the item
the server lists above it, so a new document goes to the front and a restored
one returns to its place. Its
`moveToTop` applies a one-off move, which is how the document you start editing
catches up: `useFirstLocalEdit` reports the first Y.Doc update that does not
originate from the Hocuspocus provider, and `EditedDocumentProvider`
(`app/contexts/edited-document.tsx`) carries that from `routes/doc.tsx` up to
the sidebar, which renders below the same layout but outside its `<Outlet />`.

**Scroll restoration.** React Router's `<ScrollRestoration />` puts a
reader back where they were after a reload or on back and forward: the
server-rendered preview gives the page its full height before the scripts
run, and the editor takes over at the same height. Nothing on top of that
is needed, so keep the preview and the editor drawing the same boxes (the
width and height of an image reserve its box before it loads).

**Layering.** `app/routes/` and `app/layouts/` (loaders/actions) → `app/services/`
(business logic) → `app/repos/` (Drizzle queries, one module per table) →
`app/db/`. Repos validate UUIDs before querying and return `undefined`/`[]`
rather than throwing. A repo stays inside its own domain: it never imports
another repo or writes another domain's tables. A write that has to touch
two domains (a document and its daily stat, say) is the service's job: it
opens a `transaction` from `app/db` and hands the `tx` to each repo, which
takes it as an optional last `executor: Executor = db` parameter and
returns whatever the service needs to decide (`created`, a count). Next to
the repos, `app/clients/` holds one module per
third party (`creem`, `lettermint`, `storage` for S3): it builds the SDK
client from the config and turns our calls into theirs, with no business
logic. Only services import clients. Services are grouped by domain, not
by feature: everything a document does (opening, sharing, invites,
deletion, the limit) lives in `app/services/document.ts`, so a new document
feature joins it rather than starting a file of its own.

**Forms.** TanStack Form via `useAppForm` (`app/hooks/use-app-form.ts`), which
wires the field/form component registry (`ControlledTextField`, `Checkbox`,
`OneTimePasswordField`, `SubmitButton`) and merges server `actionData` back into
client state; a form posting to a resource route passes its fetcher
(`useAppForm(…, { fetcher })`, `ControlledForm`'s `action`) and reads the
answer from it. Actions call `validateForm(request, zodSchema)` from
`app/utils/form.ts` — it enforces CSRF (throwing 403), runs the Zod schema
server-side, and derives `FormDataInfo` coercion hints from the schema shape.
Return `form.formState` on failure, or `returnFormError(...)` for
service-level errors. The same Zod schema is reused as the client `onBlur`
validator. `ControlledForm` keeps its fields in a
disabled `fieldset` until the page has hydrated: hydration resets the
fields, which would throw away anything typed or autofilled before it.

**UI.** `app/ui/` is the design system (presentational, has Storybook stories,
no data access); `app/components/` is app-specific composition. Tailwind v4 with
theme tokens defined in `@theme` in `app/app.css` — always use the `pca-*`
tokens (`bg-pca-grey-900`, `text-pca-white`, …), never raw Tailwind palette
colors. Components take explicit `colorLight`/`colorDark`, `textColorLight`/
`textColorDark` props and emit both light and `dark:` classes rather than
relying on a runtime theme. Polymorphism goes through the `as` prop and
`PolymorphicComponentPropWithRef`. Anything the page looks like per screen goes
through CSS (`max-sm:`, `lg:`, `touch-screen:`), never `useMedia`: the
server cannot know the screen, so a hook would draw the wrong thing until
hydration. `useMedia` is for behaviour, with a `false` default. A new component with real mechanics behind
it — an overlay, a menu, a form control with its own focus and keyboard
handling — is built on Base UI (`@base-ui/react`), which owns the behaviour
while `app/ui/` owns the look; the dialog, drawer, select, switch, meter and
toast already are. The `@radix-ui/*` packages still under the dropdown menu,
tooltip, separator and sidebar portal are what we reached for
before and are not the choice for anything new — leave them where they are
rather than migrating them.

**Animation.** Keyframes and their `--animate-*` tokens live in the `@theme`
block in `app/app.css` and are used through Tailwind (`animate-row-shift`,
`animate-scale-in`, …); `motion/react` is reserved for animations that
need JS (the sidebar slide in `app/ui/sidebar/sidebar-menu.tsx`, presence).
Never leave `transition-all` on an element whose `transform` is animated by
Motion or by a keyframe — the CSS transition and the animation fight over the
property and the result reads as a bounce. Gate JS-driven motion on
`useReducedMotion()`. Whatever presses down when tapped (a button, a
row, a card) shrinks through the `press:` variant (`press:scale-[0.96]`),
never `active:`: it only applies on a touch screen without reduced motion,
because with a mouse the press reads as too much. Sidebar stacking: the sidebar itself is `z-20`, the sticky
group header and the sticky bottom area are `z-10`. Above them the overlays
stack in a fixed order: topbar, dropdowns and the dialog and drawer layers at
`z-50`, tooltips at `z-60`, and the toast viewport at `z-70` so a toast stays
readable over a dialog's backdrop.

## Conventions

- `~/*` maps to `app/*`, `~/test/*` maps to `test/*`.
- Files and directories are kebab-case; a component lives in its own directory
  alongside its `.test.tsx`, `.stories.tsx`, and `__snapshots__/`.
- ESLint uses `@stylistic` customize (semicolons, single quotes, comma dangle)
  plus a hard **80-column max-len**. Run `npm run lint` before finishing.
- Route types come from `./+types/<route>`; run `npm run typecheck` (which runs
  `react-router typegen` first) after adding or renaming routes in
  `app/routes.ts`.
- Prefer `href('/doc/:id', { id })` over hand-written paths; search param keys
  live in `app/constants/search-params.ts` and shared copy in
  `app/constants/common-copies.ts`.

## Tests

Vitest with `happy-dom` and globals enabled. CSRF validation is stubbed globally
in `test/setup.ts`, which also cancels the timeouts a test leaves pending —
`input-otp` never clears its own, and one firing after happy-dom tore the window
down used to fail the run with `window is not defined` even though every test
passed.

- Repo/service tests hit the **real** test database. Build rows with the
  factories in `test/data-factories/` (faker-backed, they insert), not by hand.
- Route tests use `renderRoute(path, { params, context, searchParams })` from
  `app/utils/testing.tsx`, which resolves the module from `app/routes.ts`, wraps
  it in `createRoutesStub` plus the
  CSRF/document-title/edited-document/sidebar/socket-client providers, and
  strips middleware. Inject the session by setting
  `userSessionContext` on a `RouterContextProvider` and `vi.mock` the repos the
  route imports. A route that consumes a new context needs its provider added to
  that wrapper, otherwise every route test using it throws.
- Plain objects for non-DB assertions live in `test/fixtures/`.
- Many UI tests snapshot the **full** class string, so any change to a
  component's `className`s breaks one. Run `npx vitest run -u` and commit the
  updated `__snapshots__` as part of the change.
- Hooks are testable with `renderHook` from `@testing-library/react` (see
  `app/hooks/use-stable-order.test.ts`); anything depending on layout
  (`offsetTop`, `getBoundingClientRect`) is not — happy-dom reports zeroes, so
  verify that in Storybook instead.
- End-to-end tests are Playwright specs in `e2e/` against the dev server and
  its Postgres/Redis; they sign in through the real form as test accounts
  (`config.testAccounts`, `e2e/utils/sign-in.ts`). See `docs/e2e.md`.
  `e2e/specs/` holds one spec per domain of the app (`editor`, `auth`,
  `settings-overview`, `settings-subscription`, …): a new test joins the
  spec of its domain, under a `test.describe` for its feature, rather than
  starting a spec of its own. A test covers one scenario and its name
  says which (`a deleted folder is gone from the switch and from new
  tabs`), so a failure points at the part of the feature that broke: a
  feature with several scenarios gets one test each, not one test
  walking through all of them. Each test sets up what it needs itself,
  through a fresh user and a helper at the bottom of the spec when
  several share the setup, so they stay independent and run in parallel.
  Flows go through page objects, one per
  screen, and a domain hands its page objects out through its own `test.extend` in
  `e2e/fixtures/<domain>/test.ts` (the app-wide ones, document, sidebar
  and share panel, ride on the base `AppUser`). Helpers several specs share go in
  `e2e/utils/`, the setup project in `e2e/setup/`.
- An e2e test is the most expensive test we have (a dev server, real
  browsers, often a second user and reloads until the live server has
  stored), so it only covers what nothing but the running system can
  prove: the key journeys a user walks (signing up, writing, sharing,
  paying), the security boundaries (sign-in, redirects, who may open a
  document or its assets, revocation), and the seams between browser,
  server and live server that no lower test reaches (the server render
  handing over to the editor, reconnecting after access changes).
  Security rules themselves (how many attempts, how many codes) are
  service tests; e2e proves once per mechanism that the route enforces
  them. Everything else goes one layer down: screens into route tests,
  components and hooks into their own tests. A layout detail that
  happy-dom cannot measure is checked in Storybook, not added to e2e.
  Before adding an e2e test, check that it is one of these and that no
  existing one already walks the same path; extend that one with an
  assertion rather than starting a test next to it.
