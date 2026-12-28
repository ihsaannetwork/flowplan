// Several counts as one statement (#8): on PostgreSQL each statement is a
// round trip. Every entry is a SELECT of one number with its parameters;
// names are lower case (PostgreSQL folds unquoted aliases).
import { one } from "./db";

type Counts = Record<string, [sql: string, ...params: (string | number)[]]>;
export async function counts<T extends Counts>(queries: T): Promise<{ [K in keyof T]: number }> {
  const entries = Object.entries(queries);
  const row = await one<Record<string, number | string | null>>(
    `SELECT ${entries.map(([name, [sql]]) => `(${sql}) AS ${name}`).join(",")}`,
    ...entries.flatMap(([, [, ...params]]) => params),
  );
  return Object.fromEntries(entries.map(([name]) => [name, Number(row?.[name] || 0)])) as { [K in keyof T]: number };
}
