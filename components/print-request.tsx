"use client";
// Opening "Drucken / PDF" (#215) from anywhere. The workspace shell mounts
// the host once; the dialog itself (components/print-dialog.tsx) loads with
// the first request (#4).
import { useEffect, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { loadView } from "./view-fallback";
import { DEFAULT_PRINT_OPTIONS, initialPrintOptions, type PrintContext, type PrintOptions, type UserPrintSettings, type WorkspacePrintPresets } from "@/lib/print-options";

// `download`: the PDF file (#1205) instead of the browser's print dialog;
// `kind` "book" then also stands for several records, each a chapter.
// `templates` (#1206): where the PDF templates to offer come from (the
// workspace's, and a database's own); the chosen one reaches `run`.
export type PrintRequest = {
  kind: PrintContext;
  download?: boolean;
  templates?: { workspaceId?: string; databaseId?: string };
  run: (options: PrintOptions, templateId?: string) => void | Promise<void>;
};

let pending: PrintRequest | null = null;
let hostMounted = 0;
let lastKnown: PrintOptions = { ...DEFAULT_PRINT_OPTIONS };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
// Without the shell (a shared or published page) it prints right away
// with the last options.
export function requestPrint(request: PrintRequest) {
  if (!hostMounted) return void request.run(lastKnown);
  pending = request;
  emit();
}
export const closeRequest = () => {
  pending = null;
  emit();
};

const PrintDialog = dynamic(() => loadView(() => import("./print-dialog").then((m) => ({ default: m.PrintDialog }))), { ssr: false });

export function PrintDialogHost({
  settings,
  workspace,
  workspaceId,
  owner,
  command,
}: {
  settings: UserPrintSettings | undefined;
  workspace: WorkspacePrintPresets | undefined;
  workspaceId: string;
  // May change the workspace's presets.
  owner: boolean;
  command: (body: Record<string, unknown>) => Promise<unknown>;
}) {
  const request = useSyncExternalStore(subscribe, () => pending, () => null);
  const [mine, setMine] = useState<UserPrintSettings>(settings ?? { last: null, presets: [] });
  const [shared, setShared] = useState<WorkspacePrintPresets>(workspace ?? { presets: [], defaultId: null });
  useEffect(() => setMine(settings ?? { last: null, presets: [] }), [settings]);
  useEffect(() => setShared(workspace ?? { presets: [], defaultId: null }), [workspace]);
  useEffect(() => {
    hostMounted++;
    return () => void hostMounted--;
  }, []);
  useEffect(() => {
    lastKnown = initialPrintOptions(mine, shared);
  }, [mine, shared]);
  if (!request) return null;
  return (
    <PrintDialog
      key={`${request.kind}${request.download ? "-file" : ""}`}
      request={request}
      mine={mine}
      shared={shared}
      owner={owner}
      onMine={setMine}
      onShared={setShared}
      workspaceId={workspaceId}
      command={command}
    />
  );
}
