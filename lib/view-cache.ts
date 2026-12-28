// The last confirmed answer of a list screen (My tasks, All calendars), so
// that coming back shows it at once while the fresh one loads. Kept in this
// tab's memory only, in the app's cache (lib/swr-cache.ts), which belongs to
// one person and is emptied on sign-out and when the session ends. The key is
// the request itself: workspace, filters, day and range.
import { appCache, type SwrCache } from "./swr-cache";

const PREFIX = "view:";

export function createViewCache(cache: () => SwrCache) {
  let seen: { identity: string; readable: Set<string> } | null = null;
  return {
    get: <T>(key: string) => cache().get<T>(PREFIX + key)?.value,
    keep: <T>(key: string, value: T) => cache().set(PREFIX + key, value, { policy: "memory" }),
    drop: (key: string) => cache().delete(PREFIX + key),
    // What the person may read now: another role or workspace, or a page or
    // space that is gone, drops every kept list before one of them is shown.
    access(identity: string, readable: readonly string[]) {
      const now = new Set(readable);
      if (seen && (seen.identity !== identity || [...seen.readable].some((id) => !now.has(id))))
        cache().invalidate((key) => key.startsWith(PREFIX));
      seen = { identity, readable: now };
    },
  };
}

export const viewCache = createViewCache(appCache);
