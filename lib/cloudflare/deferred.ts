// What the first Cloudflare Workers milestone does not do
// (docs/cloudflare-workers.md): refused before any handler runs, so nothing
// half-works against missing threads, processes or a local disk.
const DEFERRED = /^(admin\/(backups|export-pages|instance-backup|instance-move|sftp-backup)|avatars|backup|book|calls|capture|display|displays|export|git|import|inbound-mail|issue-sync\/hook|mail|markdown-export|mcp\/upload|meet|move|office|print|setup\/restore|transcribe|uploads|webdav|wopi)(\/|$)/;
// The same features below other addresses: imports, exports and other ways a
// file would reach a local disk. POST /api/upload stays.
const DEFERRED_BELOW =
  /^(branding\/upload|images\/import|marketplace\/(check|import)|templates\/(import|[^/]+\/export)|whiteboards\/import|spaces\/[^/]+\/git-export(\/.*)?|pages\/[^/]+\/(zip|import-markdown|import-sheet|study\/export)|share\/[^/]+\/(files|folders\/[^/]+\/zip))$/;
// Live channels keep timers for as long as they are open, whatever the
// request says it accepts.
const LIVE = /^(live|documents\/live|share\/[^/]+\/live)$/;

// Whether every request to this address is refused below, so the Workers
// build leaves its handler out (cloudflare/next-webpack.ts).
export const deferredAddress = (path: string) => DEFERRED.test(path) || DEFERRED_BELOW.test(path);

export function deferredOnCloudflare(method: string, path: string, accept: string | null, query: URLSearchParams): Response | null {
  // 204 tells EventSource to stop reconnecting; the clients keep saving and
  // asking over ordinary requests.
  if (method === "GET" || method === "HEAD") {
    // A shared board is read at the same address; with "client" it streams.
    const live = LIVE.test(path) || (/^share\/[^/]+\/board$/.test(path) && query.has("client"));
    if (live || accept?.includes("text/event-stream")) return new Response(null, { status: 204 });
  }
  if (!deferredAddress(path)) return null;
  return Response.json({ error: "Diese Funktion ist auf dieser Instanz nicht verfügbar." }, { status: 501, headers: { "Cache-Control": "private, no-store" } });
}
