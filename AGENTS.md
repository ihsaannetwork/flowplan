<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Documentation (`docs/`)

The documentation of docs.flowplan.org lives in this repository: pages in `docs/content/docs` (German) and `docs/content/docs/en` (English, same file names; single pages in `fr/`, `zh/`), data in `docs/content/*.json` (`reference.json`, `anchor-map.json`, `screenshots.json`) and images in `docs/public/screenshots`. Change them in the same commit as the code they describe, German and English, with the version marker of the next server release (`{since=X.Y.Z}`; syntax and building blocks in the flowplan-docs README). Then `npm run regen:docs` (the in-app help `lib/ai/help-docs.json` and `docs/content/reference.json`) and commit the result with it; `tests/docs-content.test.ts` checks links, anchors, markers, screenshots and the reference data. The website itself (rendering, search, navigation in `lib/docs.ts`) is [flowplan-docs](https://github.com/yannicschuller/flowplan-docs): it fetches `docs/` at build time, and a push to `main` that touches `docs/` deploys it (`.github/workflows/docs-deploy.yml`). `docs/architecture`, `docs/specs` and the other Markdown files directly in `docs/` are internal design notes, not part of the site.

## This fork: IHSAAN on Cloudflare Workers (`ihsaannetwork/flowplan`)

Context added 2026-12-28 so a fresh agent does not have to rediscover it. Where this section conflicts with the upstream maintainer rules in `CLAUDE.md` / `.claude/rules.md` (Yannic Schuller's rules for the upstream repositories), the fork operator's current instruction wins: this fork is operated by Mikhail Wijanarko / IHSAAN, not by Yannic. Apply upstream-only workflows (PR auto-merge into upstream `main`, releases needing Yannic's OK, "talk to Yannic in German") only where they fit this fork; this fork's Workers history lands directly on its own `main`.

### Repository identity and remotes

- `origin` is `https://github.com/ihsaannetwork/flowplan.git` — this fork (public, default branch `main`, repository id `1514370807`, preserved through the transfer). Never push to `upstream`.
- `upstream` is `https://github.com/yannicschuller/flowplan.git` — read/fetch only unless the user says otherwise.
- The fork was created as `mwijanarko1/flowplan` on 2026-12-27 and transferred to the `ihsaannetwork` GitHub organisation on 2026-12-28. The old `mwijanarko1/flowplan` URL redirects to the new one; new references (docs, `FLOWPLAN_SOURCE_URL` in `wrangler.example.jsonc`) must use `ihsaannetwork/flowplan`, kept accurate as history where a dated record matters. FlowPlan is AGPL-3.0-only: the deployed Worker's `FLOWPLAN_SOURCE_URL` must point at the deployed commit under `ihsaannetwork/flowplan/tree/<DEPLOYED_COMMIT>`.
- Local checkout: `/Users/mikhail/Code/flowplan` on `main`. A T3 worktree may also exist (at `8099dc005` it was `/Users/mikhail/.t3/worktrees/flowplan/cloudflare-workers-port-ddbb5616e8357c10` on branch `cloudflare-workers-port`, same commit as `main`); always verify with `git worktree list` instead of assuming.
- The remote still carries many branches inherited from upstream. The user decided on 2026-12-28 not to prune them ("no need to prune if not needed", after a backup bundle had been made and then removed again at their instruction). Do not delete remote branches without asking. `main` is the branch that matters; at the time of writing local `main`, `origin/main` and the T3 worktree are all at `8099dc005` ("docs: add CODEBASE_MAP for the Workers port"), which includes the Workers port and the Docker removal — re-verify, do not trust the SHA blindly.

### GitHub accounts and organisation (no tokens here, ever)

Verified live on 2026-12-28. Never write tokens, passwords or secrets into this file, code, tests, commits or chat; re-authentication is the user's job.

| Account | Role in `ihsaannetwork` | Token scopes (no `admin:org` unless stated) | Notes |
| --- | --- | --- | --- |
| `ihsaan-fosis` | Owner (GitHub API role `admin`, state `active`) | `admin:org`, `delete_repo`, `gist`, `repo`, `workflow` | The IHSAAN GitHub profile the user asked to use ("use ihsaan gh profile"). Active `gh` account at the time of writing. Use for organisation admin and for this repository. |
| `mwijanarko1` | Owner (GitHub API role `admin`, state `active`) | `delete_repo`, `gist`, `read:org`, `repo`, `workflow` (no `admin:org`) | Mikhail Wijanarko's personal account; previous owner of this repository. Promoted to organisation owner on 2026-12-28 so the transfer could create the repository in the org (the org restricts public repository creation for regular members, and a transfer needs admin on the source repository plus permission to create in the target organisation). Organisation changes must run as `ihsaan-fosis`, since `mwijanarko1` has no `admin:org` scope. |

- Yes, both accounts are organisation owners: GitHub reports org owners as role `admin` in the memberships API. Verify any time with `gh api orgs/ihsaannetwork/memberships/<user>` and `gh api user/memberships/orgs/ihsaannetwork`; repository facts with `gh api repos/ihsaannetwork/flowplan`.
- Switch the active profile only on the user's say-so: `gh auth switch --hostname github.com --user ihsaan-fosis`. Check who is active with `gh auth status --hostname github.com` and `gh api user --jq .login` before any GitHub write.
- This machine is also logged into other GitHub accounts for other projects and organisations (see `gh auth status` for the current list). They are not used for this repository; do not switch to them for this fork unless the user says so. Only the two accounts above are relevant here.
- Local git commits in this fork are authored as `techihsaan <tech.ihsaan@fosis.org.uk>` (the configured `user.name`/`user.email`); keep that identity.

### Runtime: Cloudflare Workers, not Docker

- IHSAAN runs this fork on Cloudflare Workers (OpenNext build, PostgreSQL via Hyperdrive, attachments in R2), gated by `FLOWPLAN_CLOUDFLARE=1`. It is deliberately not Docker and not Cloudflare Containers. Full decision, gate table, deploy commands and proof record: `docs/cloudflare-workers.md`. Codebase map (entry points, directories, risks): `docs/CODEBASE_MAP.md` — its "Docker removal uncommitted" notes were true at mapping time; the removal is committed.
- The Docker deployment was removed from this fork on 2026-12-28 (`579cf8a10`): no `Dockerfile`, `docker/`, root/`deploy/compose/` Compose recipes, image/beta workflows, standalone archives packed from the image, or Docker-only tests. Retained on purpose: the standalone Node.js server, Helm/`render.yaml`/DigitalOcean/`deploy/install.sh` as consumers of the upstream-published `ghcr.io/yannicschuller/flowplan` image, and CI's PostgreSQL/Redis service containers (test infrastructure, not a deployment).
- Deployed instance at the time of writing: <https://ihsaan-flowplan.ihsaan-public-website.workers.dev> (Workers Paid). Backups were not set up and the instance must not be used for real data yet — re-check the status section of `docs/cloudflare-workers.md` before relying on it.
- Open question (do not assume either answer in code or copy): whether FlowPlan replaces Notion for IHSAAN or runs beside it is not decided.

### Working rules in this environment

- Never run `npm` or `npx` yourself; the user runs them via the `/build` command. Tell the user to run it — this includes `npm run regen:docs` mentioned above. Direct `node` equivalents are fine for agents (e.g. `node --import tsx --test …`, `node_modules/.bin/tsc`).
- Follow `CLAUDE.md` for commit trailers on this branch (co-authored by Yannic Schuller and Claude; recent fork commits also carry the Grok Build trailer). Transfers, branch deletions and account switches are the user's calls — ask, then verify live before and after.

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
