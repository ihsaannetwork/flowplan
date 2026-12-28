// lib/db-driver/sqlite.ts in the Cloudflare Workers build. afterCommit is
// shared with the PostgreSQL driver.
import { dbContext } from "../../db-driver/context";
import type { Db } from "../../db-driver/types";

export function createSqliteDb(): Db {
  throw new Error("SQLite is not part of the Cloudflare Workers build.");
}
export async function afterCommit() {
  try {
    await dbContext.als.exit(async () => dbContext.hooks.afterCommit?.());
  } catch (error) {
    console.error("Upload cleanup failed", error);
  }
}
