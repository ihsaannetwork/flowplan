// The cheap "did anything change?" of an instance without the live signal
// (#3): on Cloudflare Workers there are no open streams and every change
// arrives as a request to /api, so a request that wrote moves one version
// (cache_versions "changes"). A tab asks for the versions and loads the
// bootstrap again only when they moved. Elsewhere (background jobs, other
// writers) nothing is offered: the tab keeps its timed refresh.
import { all, run } from "./db";

export const changeChecksOn = () => process.env.FLOWPLAN_CLOUDFLARE === "1" || process.env.FLOWPLAN_CHANGE_CHECK === "1";

export async function noteChange() {
  await run(
    "INSERT INTO cache_versions(name,version) VALUES('changes',?) ON CONFLICT(name) DO UPDATE SET version=excluded.version",
    Math.floor(Math.random() * Number.MAX_SAFE_INTEGER),
  );
}

// What one person's tab of a workspace compares: the writes, rights, people
// and pages versions, and whose they are (another account in this browser).
export async function changeStamp(userId: string, workspaceId: string) {
  const rows = await all<{ name: string; version: number | string }>(
    "SELECT name,version FROM cache_versions WHERE name IN ('changes','roles','people',?) ORDER BY name",
    `pages:${workspaceId}`,
  );
  return `${userId}|${rows.map((r) => `${r.name}:${r.version}`).join("|")}`;
}
