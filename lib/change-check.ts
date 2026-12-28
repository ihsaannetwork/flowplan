// The cheap "did anything change?" of an instance without the live signal
// (#3): on Cloudflare Workers there are no open streams and every change
// arrives as a request to /api, so a request that wrote moves one version
// (cache_versions "changes"). A tab asks for the versions and loads the
// bootstrap again only when they moved. Elsewhere (background jobs, other
// writers) nothing is offered: the tab keeps its timed refresh.
import { all, one } from "./db";

export const changeChecksOn = () => process.env.FLOWPLAN_CLOUDFLARE === "1" || process.env.FLOWPLAN_CHANGE_CHECK === "1";

// Returns the new count: the tab whose request wrote knows from it that no
// one else wrote since its last look (lib/change-watch.ts ownChange).
export async function noteChange() {
  const row = await one<{ version: number | string }>(
    "INSERT INTO cache_versions(name,version) VALUES('changes',1) ON CONFLICT(name) DO UPDATE SET version=cache_versions.version+1 RETURNING version",
  );
  return Number(row?.version ?? 0);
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
