// The tab's side of lib/change-check.ts (#3): asks for the stamp and loads
// again only when it moved, the person's day changed or the answer says the
// access is gone. Tabs of one browser share the answers, so several visible
// windows do not each ask.
// The header on the answer of a request that wrote.
export const CHANGE_HEADER = "X-Flowplan-Change";

// The stamp after this tab's own write number `version`: unchanged when
// someone else wrote in between, so the next check loads that.
export function ownChange(stamp: string | undefined, version: number) {
  if (!stamp || !version) return stamp;
  if (version === 1 && !stamp.includes("|changes:")) return stamp.replace(/^([^|]*)/, "$1|changes:1");
  return stamp.replace(`|changes:${version - 1}|`, `|changes:${version}|`);
}

export type StampMessage = { workspaceId: string; stamp: string };
export type ChangeWatchInput = {
  workspaceId: string;
  // The stamp the shown bootstrap was built at, or the last one acted on.
  seen: () => string | undefined;
  noteSeen: (stamp: string) => void;
  fetchStamp: () => Promise<string>;
  refresh: () => Promise<unknown>;
  // False while the tab is busy opening something: asked again later.
  ready: () => boolean;
  stale: () => boolean;
  publish: (message: StampMessage) => void;
  now?: () => number;
  interval: number;
};
export function changeWatch(input: ChangeWatchInput) {
  const now = input.now ?? Date.now;
  let heard = -Infinity,
    running = false;
  async function apply(stamp: string | null) {
    if (!input.ready()) return;
    if (stamp !== null && stamp === input.seen() && !input.stale()) return;
    await input.refresh();
    if (stamp !== null) input.noteSeen(stamp);
  }
  async function guarded(work: () => Promise<void>) {
    if (running) return;
    running = true;
    try {
      await work();
    } catch {
      // Offline or a server error: the next check tries again.
    } finally {
      running = false;
    }
  }
  return {
    check: (force = false) =>
      guarded(async () => {
        // Another tab has just asked.
        if (!force && now() - heard < input.interval * 0.9) return;
        let stamp: string;
        try {
          stamp = await input.fetchStamp();
        } catch (error) {
          // Signed out or no longer a member: the full refresh tells which.
          if ([401, 403, 404].includes((error as { status?: number }).status ?? 0)) await apply(null);
          return;
        }
        input.publish({ workspaceId: input.workspaceId, stamp });
        await apply(stamp);
      }),
    hear: (message: StampMessage) => {
      // Another person's stamp never matches this tab's (it begins with the id).
      if (message.workspaceId !== input.workspaceId || message.stamp.split("|")[0] !== input.seen()?.split("|")[0]) return Promise.resolve();
      heard = now();
      return guarded(() => apply(message.stamp));
    },
  };
}
