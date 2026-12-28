// The signed-in person's row, read once per request (#2): the bootstrap asks
// some thirty preferences of it, each a round trip of its own to PostgreSQL.
// Every write empties the memo (lib/read-memo.ts), so a changed preference
// is read again. Without a memo in place it is a plain query.
import { one } from "./db";
import { memoized } from "./read-memo";

export async function userRow<T>(userId: string): Promise<T | undefined> {
  return (await memoized(`user-row:${userId}`, async () => await one("SELECT * FROM users WHERE id=?", userId))) as T | undefined;
}
