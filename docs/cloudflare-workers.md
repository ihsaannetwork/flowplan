# Cloudflare Workers hosting for IHSAAN

Status, 28 December 2026: deployed to
<https://ihsaan-flowplan.ihsaan-public-website.workers.dev> on Workers Paid. The
four proof checks and an attachment check passed there. Backups are not set up
and the deployed source is not yet published: do not use the instance for real
data yet.

## Decision and audience

Confirmed by Mikhail Wijanarko on 27 December 2026:

- Run FlowPlan on Cloudflare Workers, like the IHSAAN member portal and the
  public website.
- Do not run it in Docker. Do not use Cloudflare Containers for this work.
- The audience is all of IHSAAN, not only the tech team. Sign-in, workspace
  permissions, and backups therefore need to be solid from the first version.
- Work in a fork, not in the upstream repository. The fork is
  [ihsaannetwork/flowplan](https://github.com/ihsaannetwork/flowplan)
  (transferred from `mwijanarko1/flowplan` on 28 December 2026; the old URL
  redirects), cloned at `/Users/mikhail/Code/flowplan` on this computer. The
  upstream repository is
  [yannicschuller/flowplan](https://github.com/yannicschuller/flowplan).
  Keep the upstream remote named `upstream` and the fork remote named `origin`.
- FlowPlan is AGPL-3.0-only. If IHSAAN runs a modified version as a network
  service, IHSAAN must offer the modified source code to its users.

Open question: whether FlowPlan replaces Notion for IHSAAN or runs beside
Notion is not decided. Do not assume either answer in code or copy.

## Docker deployment removed (this fork)

28 December 2026: the Docker deployment is removed from this fork, because
IHSAAN runs FlowPlan on Workers (above). Deleted: `Dockerfile`,
`.dockerignore`, `docker/`, the root `compose.yaml` and `deploy/compose/`,
the Docker image and beta workflows (`.github/workflows/docker.yml`,
`beta.yml`, with the release workflow's image job, its Dependabot Docker
entry and the standalone archives that were packed from the image), and the
tests that only exercised the image (`tests/docker-data-lock.test.ts`,
`tests/docker-user.test.ts`, `tests/healthcheck-curl.test.ts`; the shared
drop-root tests are now `tests/drop-root.test.ts`).

Retained on purpose:

- The Helm chart (`deploy/helm/flowplan`), `render.yaml`,
  `.do/deploy.template.yaml` and `deploy/install.sh` with
  `deploy/cloud-init.yaml` pull the image published by upstream Flowplan
  (`ghcr.io/yannicschuller/flowplan`); they do not build one here.
- The standalone Node.js server (`next build`, `server.js`,
  `scripts/processes.mjs`, `npm run check:standalone`) is unchanged; the
  release no longer attaches standalone archives.
- CI's PostgreSQL (and Redis) service containers are test infrastructure,
  not an app deployment, and stay.
- App code that mentions Docker as an install method it detects
  (`FLOWPLAN_INSTALL_METHOD`, the update command for a Compose install) and
  the Litestream marker files a start script may write stay for standalone
  and upstream-image installs.

## Why Workers needs code changes

Turning features off helps, but it does not make the current code run on
Workers. Turning features off is not the same as removing the blockers below.

Checked in the source on 27 December 2026, at fork commit `fd6f308e8`:

- The database entry point imports `node:sqlite` in `lib/db.ts`. That import
  stays in the database graph even when FlowPlan is configured for PostgreSQL.
  Workers provides Node.js compatibility stubs, but SQLite calls through
  `node:sqlite` do not work there.
- Startup code in `instrumentation.ts` installs hooks on the Node HTTP server,
  including the mail relay WebSocket and WebDAV methods. Workers has no such
  server object to hook.
- PDF text, imports, and exports use `node:worker_threads` and child
  processes. Examples are `lib/pdf-text.ts` and `lib/worker-pool.ts`. Workers
  does not run worker threads or child processes in that form.
- Timed jobs run inside the server process. Reminders, automations, digests,
  scheduled backups, and cleanup depend on a process that stays alive.
  Workers invocations end when a request ends.
- Storage assumes local files and a background upload queue. Workers has no
  durable local disk.

Feature switches exist for some of the always-on work. See
[Instance features](content/docs/en/instance-features.md). Workflows and OCR
can be switched off. That does not remove the database import, the startup
hooks, the worker threads, or the timer jobs in the rest of the server code.

## First milestone

Build the smallest Workers version that proves data survives between
invocations. Keep the Next.js app and use the OpenNext adapter, as IHSAAN
does for the member portal.

In scope for the first milestone:

1. Sign in.
2. Workspace permissions. A user outside a workspace cannot read that
   workspace.
3. Basic page and task reading and saving.
4. PostgreSQL through Hyperdrive. Adapt the existing PostgreSQL driver in
   `lib/db-driver/postgres.ts` for Workers. Keep the SQLite path for upstream
   Node builds behind a build-time condition. Do not delete the upstream path
   to make the Workers build pass.
5. Attachments written directly to R2. Do not route Workers uploads through
   local files and a background queue.
6. Database migrations run as a separate step, not at Worker startup.

Proof for the first milestone. All four checks must pass:

1. A user signs in.
2. A user saves a page.
3. A fresh Worker invocation reads the saved page back. A fresh invocation
   must not rely on in-process state from the saving request.
4. A user outside the workspace cannot read the page.

Out of scope for the first milestone. Defer each item until the proof above
passes:

- Live co-editing over WebSocket or server-sent events.
- Reminders and scheduled automations. Workers Cron Triggers can run these
  later without keeping the app alive.
- OCR.
- PDF processing in worker threads.
- Heavy imports and exports.
- Cluster mode and Redis.
- In-process timers of any kind.

## Rules for the implementation work

- Keep fork changes small and separate. Upstream FlowPlan changes often.
  Every unneeded fork change is a change to re-merge on each update.
- Do not run `npm` or `npx` commands in this environment. The user runs those
  commands personally. Tell the user which command to run when a build or a
  test needs npm.
- Do not copy secrets, env files, or private runtime data into this
  repository.
- Record usernames, owners, and password-manager references only for service
  sign-ins. Never record a password.
- Distinguish confirmed decisions, proposals, code state, and live
  verification in every update. A passing build is not a user journey check.

## Implementation

The first milestone uses FlowPlan's own accounts. Everything below applies only
to a build with `FLOWPLAN_CLOUDFLARE=1`, which `open-next.config.ts` sets. The
Node.js build, SQLite included, is unchanged. (`FLOWPLAN_WORKERS` is something
else: upstream's number of worker threads. The Worker sets it to `0`.)

### Gates

| Where | What the Workers build does |
| --- | --- |
| `cloudflare/next-webpack.ts` | `next build --webpack`. Replaces `node:sqlite`, `lib/db-driver/sqlite.ts`, `sharp`, `lib/sharp-module.ts`, `tesseract.js`, `ssh2` and `pdfjs-dist` on the server with stubs in `lib/cloudflare/stubs`. Does not bundle `new Worker`. |
| `lib/db-driver/context.ts` | Always PostgreSQL. No `DATABASE_URL` is needed. |
| `lib/db-driver/index.ts`, `lib/cloudflare/context.ts` | The existing `pg` driver with one pool (5 connections) per request, on the `HYPERDRIVE` binding. No startup `options`, no named prepared statements. No query without a request, so none during the build. No opening steps. |
| `lib/file-response.ts`, `lib/cloudflare/files.ts`, `lib/db.ts` | Upload, read and delete go straight to the `FLOWPLAN_FILES` R2 binding. Every upload gets an object key of its own (`files.content_key`), which the database queues for deletion with the row. Rights and quotas are checked again in the inserting transaction. |
| `app/api/health/handler.ts` | The storage check uses a read-only R2 request. |
| `next.config.ts` (`FLOWPLAN_DATA_DIR`) | `/bundle/no-local-disk`, built in. `/bundle` is read-only, so every other way of storing a file fails instead of writing to `/tmp`, which is lost with the request. |
| `lib/document-server.ts` | `happy-dom`'s `GlobalWindow` instead of `Window`: no `vm` context, which `workerd` cannot run a script in during a request. |
| `lib/catalog-loaders.ts`, `lib/cloudflare/catalog-loaders.ts` | Language catalogues are static assets (`/_next/static/flowplan-locales/`), read through `ASSETS`, not part of the Worker. |
| `cloudflare/next-webpack.ts`, `next.config.ts` | Shiki is bundled, without grammars (code is highlighted in the browser). The help texts are kept compressed. Handlers of addresses that answer `501` are left out. |
| `lib/cloudflare/proxy/` | What `proxy.ts` loads on demand is replaced, so the proxy does not carry the server a second time: address block, embed setting and block-extension origins as single queries; custom domains and unavailable features as fixed answers. |
| `instrumentation.ts` | Registers nothing: no server hooks, timers, cluster, restart log. |
| `app/api/[...path]/route.ts`, `lib/cloudflare/deferred.ts` | `204` for `GET`/`HEAD` of `live`, `documents/live`, `share/*/live`, `share/*/board?client=…` whatever they accept, and for any request that accepts `text/event-stream`. `501` for deferred routes. |
| `lib/push.ts`, `lib/mail.ts`, `lib/webhooks.ts`, `lib/messengers.ts` | `dispatchPush`, `dispatchMail`, `dispatchWebhooks`, `dispatchMessengers` do nothing. What is queued stays in the database. |
| `lib/mcp-files.ts`, `lib/mcp-upload-links.ts` | MCP `upload_file`, `upload_file_version` and `create_upload_link` are refused (`501`). |
| `wrangler.example.jsonc` | `FLOWPLAN_WORKFLOWS=off`, `FLOWPLAN_OCR=0`, `FLOWPLAN_WORKERS=0`, `FLOWPLAN_SOURCE_URL`. A workflow switch stored in the administration would win over the variable: leave it off. |
| `lib/sign-in-access.ts` | Google sign-in only, see "Sign-in: Google only". With local login on, no first account without `FLOWPLAN_SETUP_TOKEN` (`lib/local-auth.ts`). |
| `lib/client-address.ts` | The client address is `CF-Connecting-IP`. |
| `app/opengraph-image.tsx` | No page picture (it needs `sharp`). |

Deferred routes (`501`):

- `admin/{backups,export-pages,instance-backup,instance-move,sftp-backup}`,
  `avatars`, `backup`, `book`, `calls`, `capture`, `display`, `displays`,
  `export`, `git`, `import`, `inbound-mail`, `issue-sync/hook`, `mail`,
  `markdown-export`, `mcp/upload`, `meet`, `move`, `office`, `print`,
  `setup/restore`, `transcribe`, `uploads` (parts), `webdav`, `wopi`.
- `branding/upload`, `images/import`, `marketplace/{check,import}`,
  `templates/import`, `templates/*/export`, `whiteboards/import`,
  `spaces/*/git-export`, `pages/*/{zip,import-markdown,import-sheet,study/export}`,
  `share/*/files` (guest upload), `share/*/folders/*/zip`.

The buttons for them stay visible.

Through the proxy (`lib/cloudflare/proxy/`):

- Only the host of `APP_URL`, its `APP_ALIASES` and the public-pages host answer
  pages. Every other host name, `*.workers.dev` included, gets `404`: there are
  no custom domains here.
- CalDAV and CardDAV answer `501`. Sign-in through a reverse proxy is off.
- The policy allows no connection to the marketplace or to mail servers, and no
  frame of an office server.
- A blocked address is refused, but the proxy writes no security event for it
  (the API and sign-in checks still do).

Also not working, and not refused by that list:

- Live co-editing, presence and live updates. The editor saves over
  `document.sync`; other people's changes arrive when it asks again. An open
  tab asks `GET /api/changes` every ten seconds and loads the workspace again
  only when something was written (and every 15 minutes for what moves with
  the clock alone). The counter is shared by the whole instance, so another
  person's write also causes one reload.
- Reminders, automations, workflows, digests, webhooks and push delivery, and
  scheduled cleanup: nothing runs on a timer.
- Branding pictures, workspace icons, image crop and rotate (`501` when read),
  link-card pictures, share preview images, OCR, PDF text, thumbnails.
- File viewers that the server reads from `node_modules` (`/pdfjs`, `/ironcalc`,
  `/occt`, `/libredwg`, `/typst`, `/drawio`).
- Other ways of adding a file (form answers, mobile capture and sharing, chat
  files, meeting recordings, fonts, paper templates and so on) end in a general
  error, because there is no disk to write to. Only `POST /api/upload` stores.
- Copies of pages or records do not copy their files (the copy points at a
  missing file; the original stays). Files in folders and in chat, new versions,
  record file drops and encrypted spaces are refused or unsupported.
- Attachments over 25 MB (the request is held in memory).
- `FLOWPLAN_ENCRYPTION_KEY` does not encrypt R2 objects. R2 encrypts at rest.
- Do not set `AUTH_PROXY_USER_HEADER`, `S3_*`, `FLOWPLAN_DEMO`,
  `FLOWPLAN_CLUSTER` or `SMTP_*`. No e-mail is sent, so invitations and
  password resets by e-mail do not work: pass links on by hand.

### Runtime: what was tried and what was not

Tried on 27 December 2026 in the `workerd` of the installed Wrangler 4.172.1
(compatibility date 2026-12-01, `nodejs_compat`), each in a small Worker of its
own, not in the built application:

- `happy-dom` 21.0.4: `new Window()` during a request fails (it runs a script
  in a `vm` context). `GlobalWindow` parses and serializes. Checked with the
  parsing code of `lib/document-server.ts`, `prosemirror-model` and a small
  schema of links, `<details>`, 200 paragraphs, a script, an event handler and an
  iframe: the round trip is stable and no script ran. The editor's full schema
  and the Yjs conversion were not run there.
- `scrypt` with the upstream parameters and `isMainThread` work.
- Writing below `/bundle` fails.

Not tried: `sanitize-html`, `pg` through `pg-cloudflare`, `node:async_hooks`,
the built bundle. Modules that import `node:fs`, `node:child_process` or
`node:worker_threads` stay in the bundle; their deferred paths fail if reached.
`proxy.ts` is Node.js middleware, which OpenNext calls experimental.

Limits ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
checked 27 December 2026): 64 MiB per Worker uncompressed and 1 second of
start-up time on both plans. The deployed build uploads 56,662 KiB and starts in
20 to 40 ms. CPU time is 10 ms per request on the free plan and 30 seconds by
default (at most 5 minutes) on the paid plan. One password check took about
45 ms of CPU in Node.js on this computer, and the first request of an isolate
loads the whole server bundle, so this Worker needs the paid plan.

### Fitting into a Worker

`cloudflare/cf-output.mjs` turns the OpenNext build into the output that
`cf deploy --prebuilt` uploads. It uses the installed Wrangler only as a local
bundler. It writes two modules: a small entry and the server bundle, which is
imported on the first request. As one module, the upload was refused for its
start-up CPU time (error `10021`). `--minify` keeps the size below the limit
(77.9 MiB without it in the first build). If the size grows past the limit, look
at `.open-next/*/handler.mjs.meta.json` (esbuild's list of what is in the
bundle); do not edit the generated files.

Three faults showed only when the built Worker ran in `workerd`:

- `process.cpuUsage` throws there. It is replaced on Workers.
- A promise chain shared between requests never settles. Security events are
  queued per request and kept alive with `waitUntil`.
- `sharp` slipped past its stub. It is now transpiled, so the stub applies.

The log still shows `unhandledRejection: This socket has been closed` from a
closed database socket. The local requests succeeded despite it.

### Database connections

The `pg` pool of a request is never ended. Cloudflare closes a Worker's
connections to Hyperdrive when the request ends
([connection lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/));
Hyperdrive keeps those to the database.

### Permissions and caching

The permission code is upstream's. Lookups are remembered only within one
request; lists kept between requests are checked against `cache_versions` in the
database; kept HTTP answers are off on PostgreSQL. API answers are
`private, no-store`, and there is no OpenNext incremental cache. Hyperdrive's
query cache must be **disabled**, or a removed member could still be read as a
member. Nothing in the code can check that setting.

### Setup

Deployment prerequisites:

- A PostgreSQL host for this instance only, reachable by Hyperdrive, with TLS
  and a database user of its own. Use the schema `public`. Hyperdrive ignores
  per-connection limits, so set them on the role:
  `ALTER ROLE <role> SET statement_timeout='120s'; ALTER ROLE <role> SET lock_timeout='10s'; ALTER ROLE <role> SET idle_in_transaction_session_timeout='60s';`
- R2 activated on the account, with a bucket for attachments. Done: bucket
  `ihsaan-flowplan-files`, location hint Western Europe.
- A Workers paid plan (CPU time). Done.

The present instance uses a Supabase project of its own (`ihsaan-flowplan`,
Free, `eu-west-1`, Data API off). Hyperdrive connects directly to the database
host with `verify-full` and query caching off, as the role `flowplan_worker`.
That role may read and write rows but not change the schema; `anon` and
`authenticated` have no grants. Migrations run as the database owner. A Free
Supabase project has no point-in-time recovery.

Backups are not built here. The application's own backups are deferred. Before
real use, set up and **restore once**: PostgreSQL (the provider's point-in-time
recovery, or `pg_dump`) and the R2 bucket (a copy to a second bucket or place
with any S3 tool; R2 has no automatic backup of deleted objects). Back up both
together: rows in `files` name the objects. Keep any `FLOWPLAN_ENCRYPTION_KEY`
with the backups' credentials, not in them.

Commands, from the repository root. The two `--no-save` packages stay out of
`package.json`, so the upstream lock file does not change. `cf` is Cloudflare's
CLI; give it the IHSAAN profile on every call (`--profile <profile>`).

```sh
# Build (Node.js 24 or later). OpenNext runs the buildCommand of
# open-next.config.ts: FLOWPLAN_CLOUDFLARE=1 … next build --webpack
test -f wrangler.jsonc || cp wrangler.example.jsonc wrangler.jsonc
npm ci
npm install --no-save @opennextjs/cloudflare@1.21.2 wrangler@4.172.1
NODE_OPTIONS=--max-old-space-size=12288 npx opennextjs-cloudflare build   # writes .open-next/
NODE_OPTIONS=--max-old-space-size=12288 node cloudflare/cf-output.mjs     # writes .cloudflare/output/
```

```sh
# Migrate: before the first deploy and before every new version. Fails unless
# the schema and every data step are done. Once FLOWPLAN_SECRETS_KEY exists,
# have it in the environment too.
DATABASE_URL='postgres://…' node --import tsx cloudflare/migrate.ts
```

Resources, once: a Hyperdrive configuration named `ihsaan-flowplan` with query
caching disabled, and `cf r2 buckets create --name ihsaan-flowplan-files`. Put
the Hyperdrive ID, the bucket name, `APP_URL` and `FLOWPLAN_SOURCE_URL` into
`wrangler.jsonc`, which `cf-output.mjs` reads. FlowPlan is AGPL-3.0: the source
address must show the published code of exactly the deployed revision, so push
that commit to the fork before real use and change the address with every
deployment. No secret belongs in that file.

```sh
cf deploy --prebuilt --no-provision --profile <profile> --secrets-file <file outside the repository>
```

The secrets file holds `FLOWPLAN_SECRETS_KEY` (`openssl rand -base64 32`; keep a
copy), `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, `OIDC_ADMIN_EMAILS` and, if
wanted, `OIDC_ALLOWED_EMAILS`. Without the key, two-step sign-in, unlocked share
links and stored API keys fail.
OpenNext copies the values of `.env` files into the Worker: build in a checkout
without them. Do not paste secrets into chat or commit them.

### Sign-in: Google only

`wrangler.example.jsonc` sets `FLOWPLAN_LOCAL_LOGIN=false` (no passwords, no
passkeys, no sign-up) and Google as the OpenID Connect provider.

1. In Google Cloud, create an OAuth client of type "Web application" with the
   redirect URI `<APP_URL>/api/auth/callback`.
2. `OIDC_ADMIN_EMAILS` and `OIDC_ALLOWED_EMAILS` are comma-separated. They name
   the administrators and members that are fixed in the server settings.
   Administrators add and remove others under **Settings → Instance → Sign-in &
   SSO → Who may sign in**.
3. The list is on once either variable names anyone. Without both, any Google
   account gets an account: always set `OIDC_ADMIN_EMAILS`.

`lib/sign-in-access.ts` checks the list at every sign-in and on every session,
device, API, DAV and calendar-feed credential, by the account's Google identity.
Removing a person ends their access at their next request; public share links
stay, and e-mail notifications stop only when the account is blocked.

An account made with a password before the switch gets nothing until it has a
Google identity. Sign in with Google while `FLOWPLAN_LOCAL_LOGIN` is still unset,
confirm the password once, then set it to `false`.

### Proof

Use a separate trial instance with made-up accounts and pages. No IHSAAN data
and no real members before all four pass on Cloudflare and backups have been
restored once.

| Check | Built Worker in local `workerd` | On Cloudflare |
| --- | --- | --- |
| 1. Sign in | Passed | Passed |
| 2. Save a page with a task | Passed | Passed |
| 3. Read after a restart or new deploy | Passed | Passed |
| 4. Nonmember denied | Passed | Passed |

For check 4, the nonmember got 403 from `/api/pages/<id>`, 404 from `/p/<id>`
and, asking for the other workspace, only their own. The trial accounts were
removed afterwards; the database has no account.

1. **Sign in.** Open `<APP_URL>/register?setup=<token>`, create the
   administrator, sign out, sign in.
2. **Save.** Create a page, type a unique line, wait for "saved".
3. **Fresh invocation.** Deploy again (all isolates are replaced),
   then open the page in a private window after signing in. The line must be
   there. Also check it in the database: `SELECT html FROM documents WHERE page_id='<id>'`.
4. **Nonmember denied.** Create a second account that is not a member of the
   first workspace. Signed in as that account, open the page's address and
   `<APP_URL>/api/pages/<id>`. Both must refuse and show none of the text.

Smoke checks:

- Tasks: add a checklist item in a page, reload, tick it, reload. Create a
  database, add a record, change a field, reload.
- Attachments: add a picture under 25 MB to a page, reload, download it, and see
  the object in the bucket. Remove the page to the trash, delete it permanently,
  and see the object gone. As the second account, `GET /api/files/<id>` must refuse.
- Removal: remove a member from a workspace; their next request must be refused.

### Checked and not checked

Checked: the build, the type check, the migration into an empty database, the
upload and start-up of the Worker, `/api/health` answering 200 on Cloudflare
(database and bucket), and the four proofs in local `workerd` and on
Cloudflare. On Cloudflare, a 2 MB attachment was uploaded and downloaded with
the same bytes, a nonmember got 403, and permanent deletion removed the row and
the R2 object.

The full test run had 11,112 passes, 7 failures and 69 skips. Six of the
failures also happen on the unchanged commit `c155017c1`. One comes from this
port: `tests/storage-counting.test.ts` does not yet list
`lib/cloudflare/files.ts` among the modules that store files.

Not checked: the Turbopack build, the screens in a browser, the task and member
removal smoke checks, backups and their restore.

## Open questions

- Whether FlowPlan replaces Notion. See the open question above.

## Sources

- FlowPlan fork, commit `fd6f308e8`, forked 27 December 2026 as
  `mwijanarko1/flowplan`, transferred to the `ihsaannetwork` organisation on
  28 December 2026:
  [ihsaannetwork/flowplan](https://github.com/ihsaannetwork/flowplan).
- FlowPlan source checks, 27 December 2026: `lib/db.ts`,
  `lib/db-driver/postgres.ts`, `lib/pdf-text.ts`, `lib/worker-pool.ts`,
  `lib/storage.ts`, and `instrumentation.ts` in this repository.
- [Instance features](content/docs/en/instance-features.md),
  [PostgreSQL](content/docs/en/postgresql.md), and
  [Cluster mode](content/docs/en/cluster.md) in this repository.
- [Cloudflare Workers Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/),
  [Next.js on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/),
  [Hyperdrive with PostgreSQL](https://developers.cloudflare.com/hyperdrive/examples/connect-to-postgres/),
  and [Workers Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/),
  checked 27 December 2026.
- [OpenNext Cloudflare adapter](https://opennext.js.org/cloudflare) and the
  published `@opennextjs/cloudflare` 1.21.2 package;
  [Hyperdrive connection lifecycle](https://developers.cloudflare.com/hyperdrive/concepts/connection-lifecycle/),
  [query caching](https://developers.cloudflare.com/hyperdrive/concepts/query-caching/),
  [Workers `node:fs`](https://developers.cloudflare.com/workers/runtime-apis/nodejs/fs/),
  checked 27 December 2026.
