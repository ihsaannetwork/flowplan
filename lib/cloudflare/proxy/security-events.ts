// The proxy's address block in the Workers build (lib/security-events.ts
// blockedRequest, without the database layer and the event log): same hash,
// same networks, list read again after 15 seconds.
import { createHmac } from "node:crypto";
import { networkOf, normalAddress } from "../../ip-network";
import { singleQuery } from "../context";

type Blocks = { at: number; pepper: string; addresses: Set<string>; networks: Set<string> };
let cache: Blocks | null = null;

async function blocks(now: number): Promise<Blocks> {
  if (cache && now - cache.at < 15_000) return cache;
  const rows = await singleQuery<{ kind: string; value: string }>(
    "SELECT kind,value FROM security_blocks WHERE until IS NULL OR until>$1 UNION ALL SELECT 'pepper',value FROM instance_settings WHERE key='securityPepper'",
    [now],
  );
  const pepper = rows.find((r) => r.kind === "pepper")?.value;
  return (cache = {
    at: now,
    pepper: pepper ? (JSON.parse(pepper) as string) : "",
    addresses: new Set(rows.filter((r) => r.kind === "address").map((r) => r.value)),
    networks: new Set(rows.filter((r) => r.kind === "network").map((r) => r.value)),
  });
}

export async function blockedRequest(headers: Headers, now = Date.now()) {
  const ip = normalAddress(headers.get("cf-connecting-ip") || "");
  if (!ip) return false;
  const current = await blocks(now);
  if (current.networks.has(networkOf(ip))) return true;
  return current.addresses.has(createHmac("sha256", current.pepper).update(`address:${ip}`).digest("hex").slice(0, 32));
}
