// What the Cloudflare Workers build takes from its bindings
// (docs/cloudflare-workers.md). OpenNext publishes the request's context
// under this symbol; read directly, so the Node.js build needs no Cloudflare
// package. Only reached when FLOWPLAN_CLOUDFLARE=1 was set at build time.
import pg from "pg";
import type { PostgresOptions } from "../db-driver/postgres";

export type R2ObjectHead = { size: number; uploaded: Date };
export type R2Files = {
  head(key: string): Promise<R2ObjectHead | null>;
  get(key: string, options?: { range: { offset: number; length: number } }): Promise<{ body: ReadableStream<Uint8Array> } | null>;
  put(key: string, value: Uint8Array): Promise<unknown>;
  delete(key: string): Promise<void>;
};
type Assets = { fetch(url: URL): Promise<Response> };
type Context = { env: { HYPERDRIVE?: { connectionString: string }; FLOWPLAN_FILES?: R2Files; ASSETS?: Assets }; ctx: { waitUntil(work: Promise<unknown>): void } };

// workerd has process.cpuUsage but throws from it; the server metrics call it
// on every document save. Workers report CPU time themselves.
if (process.env.FLOWPLAN_CLOUDFLARE === "1") process.cpuUsage = () => ({ user: 0, system: 0 });

function requestContext(): Context {
  const context = (globalThis as unknown as Record<symbol, Context | undefined>)[Symbol.for("__cloudflare-context__")];
  // Also the guard against queries during the build: there is no request.
  if (!context) throw new Error("No Cloudflare request context: bindings are only available while a request runs.");
  return context;
}

export function r2Files(): R2Files {
  const bucket = requestContext().env.FLOWPLAN_FILES;
  if (!bucket) throw new Error("The R2 binding FLOWPLAN_FILES is missing.");
  return bucket;
}

export function assetFiles(): Assets {
  const assets = requestContext().env.ASSETS;
  if (!assets) throw new Error("The assets binding ASSETS is missing.");
  return assets;
}

// One query on a connection of its own, closed at once: for the proxy, which
// is a bundle of its own and must not keep a second pool open.
export async function singleQuery<T extends pg.QueryResultRow>(text: string, values: unknown[] = []): Promise<T[]> {
  const { env } = requestContext();
  if (!env.HYPERDRIVE) throw new Error("The Hyperdrive binding HYPERDRIVE is missing.");
  const client = new pg.Client({ connectionString: env.HYPERDRIVE.connectionString, connectionTimeoutMillis: 10_000 });
  await client.connect();
  try {
    return (await client.query<T>(text, values)).rows;
  } finally {
    await client.end().catch(() => {});
  }
}

// Work that goes on after the answer, one piece after the other within its
// request. A queue shared between requests would not work here: a promise of
// one request never settles for another.
const queues = new WeakMap<object, Promise<unknown>>();
export function queueForRequest<T>(start: () => Promise<T>): Promise<T> {
  const { ctx } = requestContext();
  const work = (queues.get(ctx) || Promise.resolve()).then(start, start);
  const settled = work.catch(() => {});
  queues.set(ctx, settled);
  ctx.waitUntil(settled);
  return work;
}

// Workers do not allow I/O to outlive or cross requests: one small pool per
// request (its ExecutionContext), so later requests of the same isolate
// connect anew. Hyperdrive keeps the connections to the server.
const pools = new WeakMap<object, pg.Pool>();
function requestPool(config: pg.PoolConfig): pg.Pool {
  const { env, ctx } = requestContext();
  let pool = pools.get(ctx);
  if (pool) return pool;
  if (!env.HYPERDRIVE) throw new Error("The Hyperdrive binding HYPERDRIVE is missing.");
  pool = new pg.Pool({
    connectionString: env.HYPERDRIVE.connectionString,
    // Workers allow six open connections per request.
    max: 5,
    // No idle timers; the connections end with the request.
    idleTimeoutMillis: 0,
    connectionTimeoutMillis: config.connectionTimeoutMillis,
    application_name: config.application_name,
  });
  pool.on("error", (error) => console.error("Postgres pool error", error));
  pools.set(ctx, pool);
  return pool;
}

// For createPostgresDb (lib/db-driver): its "pool" only forwards to the pool
// of the running request. No startup `options` (search_path, timeouts):
// Hyperdrive pools in transaction mode, so set them on the database role. No
// named prepared statements: connections live for one request.
export function cloudflarePostgresOptions(): Partial<PostgresOptions> {
  return {
    prepare: false,
    createPool: (config) => {
      const facade = {
        connect: () => requestPool(config).connect(),
        on: () => facade,
        end: async () => {},
      };
      return facade as unknown as pg.Pool;
    },
  };
}
