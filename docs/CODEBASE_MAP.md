---
last_mapped: 2026-12-28T00:47:00Z
---

# Codebase Map

Mapped in the Cloudflare Workers port worktree (`cloudflare-workers-port`
branch, fork of `yannicschuller/flowplan`) with the Docker deployment
removal still uncommitted. Scanner inventory (cartographer bundle,
1 MiB/file cap, hidden directories skipped): 6,954 files, ~21.1M tokens —
`lib/` and `tests/` dominate, then `components/`. The scanner excludes
`.github/`, `.claude/`, `.do/`, `.next/` and `node_modules/`; those are
mapped manually below.

## System Overview

Flowplan is a self-hosted workspace app (documents, databases, whiteboards,
mail, calls, tasks) built as a single Next.js App Router application.
Two runtimes share the code:

- **Upstream Node.js build** — `next build` with `output: "standalone"`,
  SQLite via `node:sqlite` by default or PostgreSQL via `DATABASE_URL`,
  run as `node server.js` (or `scripts/processes.mjs` for several
  processes behind one port).
- **IHSAAN Cloudflare Workers build (this fork)** — gated by
  `FLOWPLAN_CLOUDFLARE=1` (set by `open-next.config.ts`). PostgreSQL via
  Hyperdrive, attachments in R2, timers/worker-threads/child processes
  deferred (`501`). Full gate table, limits and deploy commands:
  [docs/cloudflare-workers.md](cloudflare-workers.md).

There is no Docker build in this fork any more (removed 2026-12-28,
uncommitted at mapping time): no `Dockerfile`, `docker/`, root
`compose.yaml` or `deploy/compose/`. The Helm chart, `render.yaml`,
`.do/deploy.template.yaml` and `deploy/install.sh` remain as consumers of
the image published by upstream Flowplan
(`ghcr.io/yannicschuller/flowplan`).

Entry points:

| Entry | Role |
| --- | --- |
| `app/page.tsx`, `app/layout.tsx` | Root page and shell |
| `app/api/[...path]/route.ts` | Catch-all API dispatch (Workers deferred-route gate lives here and in `lib/cloudflare/deferred.ts`) |
| `proxy.ts` | Next.js middleware (host, embed and domain policy) |
| `instrumentation.ts` | Node startup hooks (timers, mail relay, WebDAV); registers nothing on Workers |
| `scripts/production-server.mjs` | Standalone production server helper |
| `scripts/processes.mjs` | Multi-process supervisor (`FLOWPLAN_PROCESSES`) next to `server.js` |
| `cloudflare/cf-output.mjs`, `cloudflare/migrate.ts` | Workers output shaping and the separate migration step |

## Directory Guide

| Path | What lives there |
| --- | --- |
| `app/` (331 files) | App Router pages, `app/api/` route handlers (136 files), and per-feature CSS (`*.css` beside the routes) |
| `lib/` (2,018 files) | Server core. Largest areas: `db-driver/` (SQLite + PostgreSQL drivers, schema), `ai/`, `workflows/`, `importers/`, `displays/`, `calls/`, `mail*/`, `cluster/`. Big single files: `lib/openapi.ts`, `lib/db.ts`, `lib/api.ts`. Workers replacements in `lib/cloudflare/` (`context.ts` Hyperdrive/pg, `files.ts` R2, `deferred.ts`, `proxy/`, `stubs/`) |
| `components/` (1,199 files) | Client UI. Biggest: `workspace-app.tsx`, `database-view.tsx`, `editor.tsx`, plus `settings/`, `office/`, `whiteboard/`, `mail/`, `calls/`, `workflow/`, `study/`, `ink/`, `notebook/` |
| `tests/` (2,379 files) | `tests/*.test.ts` — 1,396 `node:test` files (SQLite job); `tests/browser/` — 810 Playwright specs; `tests/rights/`, `tests/visual/`, `tests/helpers/` (fake S3, postgres backend, cleanup), `tests/fixtures/` |
| `scripts/` (117 files) | Build checks (`check-standalone.mjs`, `quality-check.mjs`), DB tools (`db-migrate.mjs`, `db-schema.mjs`, `move.mjs`, `drop-root.mjs`), generators (`regen.mjs`, `docs-reference.mjs`, `help-docs.mjs`, `i18n.mjs`, `generate-sdk.mjs`), gallery/site-media/feature-media screenshot tooling, release helpers (`release-notes.mjs`, `contributors.mjs`), loadtest |
| `docs/` | Site content: `content/docs/*.md` (German) + `content/docs/en/*.md` (English mirrors), single pages in `fr/`, `zh/`; data in `content/*.json` (`reference.json`, `anchor-map.json`, `screenshots.json`); images in `public/screenshots`. Internal notes (not the site): `architecture/`, `specs/`, `cloudflare-workers.md` (this fork’s Workers design/deploy record), this map |
| `cloudflare/` | Workers plumbing: `next-webpack.ts` (build with stubs for `node:sqlite`, `sharp`, …), `cf-output.mjs`, `migrate.ts`, `gzip-json-loader.cjs` |
| `deploy/` | `helm/flowplan/` chart (single pod SQLite default, `cluster.enabled` for HA) + `install.sh`/`cloud-init.yaml` one-click installers (upstream image) |
| `.github/workflows/` | `ci.yml`, `browser.yml`, `visual.yml` (required checks), `release.yml` (version, notes, tag, GitHub release, Helm chart — no image job), `helm.yml`, `regen.yml`, `docs-deploy.yml`, `gallery.yml`, `site-media.yml`, `pr-screenshots.yml`, reusable `reusable-spam-guard.yml` / `reusable-infra-retry.yml` + callers. No Docker/beta workflows |
| `locales/` | UI catalogues (9 languages + `reference/de.json`); American variants via `scripts/i18n.mjs` |
| `public/` | Static assets (2.4M tokens scanned; draw.io itself is fetched into `vendor/drawio` by `scripts/drawio-fetch.mjs`, not committed) |
| `sdk/`, `official-flowlets/`, `extensions/`, `integrations/`, `examples/` | Generated TypeScript SDK + hand-written clients, official flowlets and marketplace content, browser extensions, integration examples |
| `release-notes/` | `unreleased/*.json` fragments collected by `release.yml` into `<version>.json`; `CHANGELOG.md` at root is generated with them |
| Root configs | `next.config.ts` (deployment id, E2E-build refusal, Workers `/bundle` rules), `open-next.config.ts`, `wrangler.example.jsonc` (copy to `wrangler.jsonc`, git-ignored secrets live elsewhere), `package.json` (scripts are the command surface), `proxy.ts`, `instrumentation.ts` |

Where task guidance lives:

- `AGENTS.md` — read the bundled Next.js docs in `node_modules/next/dist/docs/` before Next APIs; the `docs/` contribution rules (DE+EN together, version markers, `npm run regen:docs`).
- `CLAUDE.md` → `.claude/rules.md` — maintainer’s standing rules (next server release 0.17.1; UI/interface/CSS rules; tests that bite in review).
- `CONTRIBUTING.md`, `DESIGN.md`, `PRODUCT.md` — contributor, design and product overviews.
- `docs/cloudflare-workers.md` — this fork’s Workers decisions, gates, limits, deploy and proof record; also reserves `npm`/`npx` to the user in this environment.
- `.claude/skills/` — maintainer workflows (`ship`, `release`, `issue`, `deps`, `changes`, `announce`, …).

## Key Workflows

1. **Develop / build (Node upstream).** `npm ci`, `npm run dev` for the
   dev server, `npm run build` + `npm run check:standalone` for the
   standalone server. In this environment the user runs `npm`/`npx`
   personally (`/build`); agents use direct `node` equivalents
   (`node --import tsx --test …`, `node_modules/.bin/tsc`).
2. **Workers build and deploy (IHSAAN).** Commands, prerequisites and
   secrets handling in `docs/cloudflare-workers.md`: OpenNext build →
   `cloudflare/cf-output.mjs` → `cloudflare/migrate.ts` migrations
   (separate step) → `cf deploy --prebuilt`. Nothing runs at Worker
   startup; Hyperdrive query caching must stay disabled.
3. **Tests and CI.** `npm test` (SQLite, sharded), `npm run test:db`
   (PostgreSQL job; file selection by `scripts/db-tests.mjs` through
   imports), `npm run test:e2e` / `test:visual`. `ci.yml` runs unit +
   build (standalone check, quality budgets) + PostgreSQL service jobs;
   required checks are `test`, `browser`, `visual`. PostgreSQL/Redis CI
   service containers are test infrastructure, not a deployment.
4. **Docs.** Edit German and English pages in the same change, mark new
   sections `{since=<next release>}`, then regenerate
   (`npm run regen:docs` → `docs/content/reference.json`,
   `lib/ai/help-docs.json`); `tests/docs-content.test.ts` checks links,
   anchors, markers, screenshots and reference data.
5. **Release.** `release.yml` (manual): bump `package.json` + Helm chart
   version, collect `release-notes/unreleased/` fragments, changelog,
   tag, GitHub release, publish Helm chart to GHCR. No image build in
   this fork.
6. **Data moves.** SQLite↔PostgreSQL via `scripts/db-migrate.mjs`
   (+ `db-schema.mjs` schema step, `db-search-rebuild.mjs`); whole-instance
   move/restore via `scripts/move.mjs` and the in-app backup/restore
   (`lib/instance-*`). On Workers these paths are deferred.

## Known Risks

- **Monolith files.** `lib/db.ts`, `lib/openapi.ts`, `lib/db-driver/`,
  `components/workspace-app.tsx` and `components/database-view.tsx` are
  each 100k+ tokens. Navigate by import graph and search, not by reading
  linearly; `scripts/db-tests.mjs` shows the import-reachability trick CI
  uses.
- **Dual runtime drift.** Behavior gated by `FLOWPLAN_CLOUDFLARE` lives in
  `lib/cloudflare/`, `cloudflare/next-webpack.ts` stubs and
  `docs/cloudflare-workers.md`’s gate table. A deferred route that still
  shows its button is expected; a Node-only import leaking into the
  Workers bundle is not.
- **Generated files go stale silently in diffs.** `docs/content/reference.json`,
  `lib/ai/help-docs.json`, `lib/ai/*` help data, `sdk/` and
  `feature-catalog.json` are generated — regenerate with the matching
  `scripts/*.mjs` instead of editing by hand.
- **Uncommitted Docker removal.** At mapping time the working tree deletes
  the Dockerfile/`docker/`/Compose files and image workflows while
  keeping upstream-image consumers (Helm, Render, DigitalOcean,
  `install.sh`). Docs and skills still describe the upstream image in
  places; that split is deliberate (see `docs/cloudflare-workers.md`).
- **Scanner blind spots.** Hidden directories and files over 1 MiB are
  excluded from the counts above (e.g. most of `locales/*.json`,
  `.github/workflows/`, skills), so directory sizes are lower bounds.
