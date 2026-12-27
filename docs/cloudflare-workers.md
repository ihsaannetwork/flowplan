# Cloudflare Workers hosting for IHSAAN

Status: Proposed implementation direction, 27 December 2026. This page is context
for the implementation work. It is not implemented code and not a live check.
No build has run in this checkout yet.

## Decision and audience

Confirmed by Mikhail Wijanarko on 27 December 2026:

- Run FlowPlan on Cloudflare Workers, like the IHSAAN member portal and the
  public website.
- Do not run it in Docker. Do not use Cloudflare Containers for this work.
- The audience is all of IHSAAN, not only the tech team. Sign-in, workspace
  permissions, and backups therefore need to be solid from the first version.
- Work in a fork, not in the upstream repository. The fork is
  [mwijanarko1/flowplan](https://github.com/mwijanarko1/flowplan), cloned at
  `/Users/mikhail/Code/flowplan` on this computer. The upstream repository is
  [yannicschuller/flowplan](https://github.com/yannicschuller/flowplan).
  Keep the upstream remote named `upstream` and the fork remote named `origin`.
- FlowPlan is AGPL-3.0-only. If IHSAAN runs a modified version as a network
  service, IHSAAN must offer the modified source code to its users.

Open question: whether FlowPlan replaces Notion for IHSAAN or runs beside
Notion is not decided. Do not assume either answer in code or copy.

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

## Open questions

- Which sign-in does the first milestone use. FlowPlan native accounts first,
  or the member portal sign-in. Decide before the milestone starts.
- Which PostgreSQL provider Hyperdrive connects to, and where that database
  is hosted.
- Which feature switches stay off in the Workers build. List the exact
  switches in code and in this page when the list is decided.
- Whether FlowPlan replaces Notion. See the open question above.

## Sources

- FlowPlan fork, commit `fd6f308e8`, forked 27 December 2026:
  [mwijanarko1/flowplan](https://github.com/mwijanarko1/flowplan).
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
