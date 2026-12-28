// lib/plugin-origins.ts pluginFrameOrigins for the Workers proxy: the same
// origins, read without the database layer.
import { singleQuery } from "../context";

const origin = (value: string) => {
  try {
    const url = new URL(value.trim());
    return /^https?:$/.test(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
};

export async function pluginFrameOrigins(): Promise<string[]> {
  const out = new Set<string>();
  for (const part of (process.env.PLUGIN_ALLOWED_ORIGINS || "").split(/[\s,]+/)) {
    const url = origin(part);
    if (url?.protocol === "https:") out.add(url.origin);
  }
  const extension = origin(process.env.FLOWPLAN_EXTENSION_ORIGIN || "");
  if (extension?.pathname === "/") out.add(extension.origin);
  try {
    for (const row of await singleQuery<{ origin: string }>("SELECT DISTINCT origin FROM plugins WHERE enabled=1"))
      if (/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(row.origin)) out.add(row.origin);
  } catch {}
  return [...out].sort();
}
