// Independent reads side by side (#2, #8): on PostgreSQL every statement is a
// round trip, so reads that wait for each other add up to seconds. At most
// `limit` at a time (a Workers request's pool has five connections); inside a
// transaction one after the other, as it has one connection. The result has
// the tasks' keys in their order.
import { inTransaction } from "./db";

const LIMIT = 5;

type Tasks = Record<string, () => unknown>;
export async function inParallel<T extends Tasks>(tasks: T, limit = LIMIT): Promise<{ [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const keys = Object.keys(tasks);
  const values: unknown[] = new Array(keys.length);
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < keys.length) {
      const i = next++;
      try {
        values[i] = await tasks[keys[i]]();
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  const width = inTransaction() ? 1 : Math.min(limit, keys.length);
  await Promise.all(Array.from({ length: width }, worker));
  return Object.fromEntries(keys.map((key, i) => [key, values[i]])) as { [K in keyof T]: Awaited<ReturnType<T[K]>> };
}
