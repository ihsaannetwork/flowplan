// The open tab's cheap change checks (#3, lib/change-watch.ts): every few
// seconds while shown, at once when the device is back online, shared
// between the tabs of a browser.
import { useEffect, useRef, type RefObject } from "react";
import { changeWatch, type StampMessage } from "@/lib/change-watch";
import { visiblePoll } from "@/lib/visible-poll";
import { localToday } from "@/lib/task-due";
import type { Bootstrap } from "@/lib/types";
import { api } from "./ui";
import { POLL_REFRESH_MS } from "./use-workspace-signals";

// The timed bootstrap with change checks: what moves with the clock alone
// (banners, maintenance) shows within this time.
export const CHECKED_REFRESH_MS = 15 * 60_000;

export function useChangeChecks(
  enabled: boolean,
  boot: Bootstrap,
  bootRef: RefObject<Bootstrap>,
  navigating: RefObject<boolean>,
  refresh: () => Promise<unknown>,
) {
  const seen = useRef(boot.changes);
  // What the newest bootstrap was built at needs no refresh.
  useEffect(() => {
    seen.current = boot.changes;
  }, [boot.changes]);
  const workspaceId = boot.workspace.id;
  useEffect(() => {
    if (!enabled) return;
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("flowplan-changes") : null;
    const watch = changeWatch({
      workspaceId,
      seen: () => seen.current,
      noteSeen: (stamp) => {
        seen.current = stamp;
      },
      fetchStamp: async () => (await api<{ stamp: string }>(`/api/changes?workspace=${workspaceId}`)).stamp,
      refresh,
      ready: () => !navigating.current,
      // A new day: tasks due today count anew without any change.
      stale: () => !!bootRef.current.taskDay && bootRef.current.taskDay !== localToday(),
      publish: (message) => channel?.postMessage(message),
      interval: POLL_REFRESH_MS,
    });
    if (channel)
      channel.onmessage = (event: MessageEvent<StampMessage>) => {
        if (document.visibilityState !== "hidden") void watch.hear(event.data);
      };
    const online = () => void watch.check(true);
    window.addEventListener("online", online);
    const stop = visiblePoll(() => void watch.check(), POLL_REFRESH_MS);
    return () => {
      stop();
      window.removeEventListener("online", online);
      channel?.close();
    };
  }, [enabled, workspaceId, bootRef, navigating, refresh]);
}
