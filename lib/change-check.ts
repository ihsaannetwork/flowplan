// The cheap "did anything change?" of an instance without the live signal
// (#3): on Cloudflare Workers there are no open streams and every change
// arrives as a request to /api, so a request that wrote moves one version
// (cache_versions "changes"). A tab asks for the versions and loads the
// bootstrap again only when they moved. Elsewhere (background jobs, other
// writers) nothing is offered: the tab keeps its timed refresh.
import { AsyncLocalStorage } from "node:async_hooks";
import { all, one } from "./db";

export const changeChecksOn = () => process.env.FLOWPLAN_CLOUDFLARE === "1" || process.env.FLOWPLAN_CHANGE_CHECK === "1";

// A write that concerns one workspace alone (a document saved while someone
// types, far the most frequent): tabs of other workspaces stay as they are.
const scope = new AsyncLocalStorage<{ workspace: string | null }>();
export function scopeChange(workspaceId: string) {
  const current = scope.getStore();
  if (current) current.workspace = workspaceId;
}
export async function withChangeScope<T>(run: () => T | Promise<T>): Promise<{ response?: T; error?: unknown; workspace: string | null }> {
  const current: { workspace: string | null } = { workspace: null };
  try {
    const response = await scope.run(current, run);
    return { response, workspace: current.workspace };
  } catch (error) {
    return { error, workspace: current.workspace };
  }
}

// Returns the new count: the tab whose request wrote knows from it that no
// one else wrote since its last look (lib/change-watch.ts ownChange).
export async function noteChange(workspaceId?: string | null) {
  const row = await one<{ version: number | string }>(
    "INSERT INTO cache_versions(name,version) VALUES(?,1) ON CONFLICT(name) DO UPDATE SET version=cache_versions.version+1 RETURNING version",
    workspaceId ? `edits:${workspaceId}` : "changes",
  );
  return Number(row?.version ?? 0);
}

// What one person's tab of a workspace compares: the writes, rights, people
// and pages versions, and whose they are (another account in this browser).
export async function changeStamp(userId: string, workspaceId: string) {
  const [rows, inbox] = await Promise.all([
    all<{ name: string; version: number | string }>(
      "SELECT name,version FROM cache_versions WHERE name IN ('changes','roles','people',?,?) ORDER BY name",
      `pages:${workspaceId}`,
      `edits:${workspaceId}`,
    ),
    // The person's notifications reach every workspace's tab.
    one<{ n: number | string; unread: number | string | null; newest: string | null }>(
      "SELECT COUNT(*) n,SUM(CASE WHEN read_at IS NULL THEN 1 ELSE 0 END) unread,MAX(created_at) newest FROM notifications WHERE user_id=?",
      userId,
    ),
  ]);
  return `${userId}|${rows.map((r) => `${r.name}:${r.version}`).join("|")}|inbox:${inbox?.n}.${inbox?.unread ?? 0}.${inbox?.newest ?? ""}`;
}
