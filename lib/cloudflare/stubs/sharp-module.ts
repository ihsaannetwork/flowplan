// lib/sharp-module.ts in the Cloudflare Workers build: callers already do
// without sharp.
export function setUpSharp() {}
export function sharpModule(): Promise<null> {
  return Promise.resolve(null);
}
