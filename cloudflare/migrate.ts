// The migration step of a Cloudflare Workers deployment, run on Node.js
// before the Worker of a new version: the Worker itself never changes the
// schema. Does what the Node.js server does at its first use of a PostgreSQL
// database: schema, search indexes, data steps.
//
//   DATABASE_URL=postgres://… node --import tsx cloudflare/migrate.ts
//
// DATABASE_URL is the server itself, not Hyperdrive.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SCHEMA_VERSION, schemaVersion } from "../lib/db";
import { failedDataSteps } from "../lib/data-steps";
import { closeDatabase, database, openingState } from "../lib/db-driver";

async function main() {
  if (!/^postgres(ql)?:\/\//i.test(process.env.DATABASE_URL?.trim() || "")) throw new Error("DATABASE_URL=postgres://… is needed.");
  // The Worker uses the default schema and no upload queue.
  if ((process.env.FLOWPLAN_PG_SCHEMA?.trim() || "public") !== "public") throw new Error("The Cloudflare Workers build uses the schema public only.");
  if (process.env.S3_BUCKET?.trim()) throw new Error("Unset S3_BUCKET: the Worker writes to R2 itself, without the upload queue.");
  // An empty data folder: opening a database also loads a restore waiting in
  // the data folder, which must not happen to the hosted database.
  process.env.FLOWPLAN_DATA_DIR = mkdtempSync(join(tmpdir(), "flowplan-migrate-"));
  try {
    // Runs the opening steps, and fails if the database does not answer.
    await database().one("SELECT 1");
    const { state, error } = openingState();
    if (state !== "done") throw new Error(error || `Migration did not finish (${state}).`);
    const [failed] = failedDataSteps();
    if (failed) throw new Error(`Data step ${failed[0]} failed: ${failed[1]}`);
    const version = await schemaVersion();
    if (version < SCHEMA_VERSION) throw new Error(`The database schema is at ${version}, this version needs ${SCHEMA_VERSION}.`);
  } finally {
    await closeDatabase();
  }
  console.log("Database is ready for the Worker.");
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
