// Client addresses as the address blocks see them (lib/security-events.ts).
// Pure, so the Cloudflare Workers proxy needs no database code for it.
import { isIP } from "node:net";

// "::ffff:203.0.113.7" → "203.0.113.7"; anything that is no address → "".
export function normalAddress(address: string) {
  const value = address.trim().replace(/^\[|\]$/g, "").replace(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i, "$1");
  return isIP(value) ? value.toLowerCase() : "";
}

// The network an address belongs to: IPv4 /24, IPv6 /48.
export function networkOf(address: string) {
  const ip = normalAddress(address);
  if (!ip) return "";
  if (isIP(ip) === 4) return `${ip.split(".").slice(0, 3).join(".")}.0/24`;
  const [head, tail = ""] = ip.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = ip.includes("::") ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  return `${groups
    .slice(0, 3)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/48`;
}
