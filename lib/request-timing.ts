// Where a slow request spends its time (#2): the stages of the start page and
// the bootstrap, with the PostgreSQL statements, their summed time and the
// waits for a connection. Numbers only – no SQL, no ids. Statements that run
// side by side each count, so sqlMs can exceed the total. On Workers the
// clock moves only with I/O, which is what is measured here.
import { AsyncLocalStorage } from "node:async_hooks";

type Timing = { queries: number; sqlMs: number; connectMs: number; stages: Record<string, number> };
const store = ((globalThis as { flowplanTiming?: AsyncLocalStorage<Timing> }).flowplanTiming ??= new AsyncLocalStorage<Timing>());

export function noteQuery(ms: number) {
  const timing = store.getStore();
  if (!timing) return;
  timing.queries++;
  timing.sqlMs += ms;
}
export function noteConnect(ms: number) {
  const timing = store.getStore();
  if (timing) timing.connectMs += ms;
}
// The time of one stage of the request being timed; without one just fn().
export async function stage<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const timing = store.getStore();
  if (!timing) return await fn();
  const start = performance.now();
  try {
    return await fn();
  } finally {
    timing.stages[name] = (timing.stages[name] || 0) + (performance.now() - start);
  }
}
// Runs fn timed; `header` is the Server-Timing value, `line` a log line.
export async function timedRequest<T>(route: string, fn: () => Promise<T>): Promise<{ value: T; header: string; line: string }> {
  const timing: Timing = { queries: 0, sqlMs: 0, connectMs: 0, stages: {} };
  const start = performance.now();
  const value = await store.run(timing, fn);
  const ms = (n: number) => Math.round(n);
  const stages = Object.entries(timing.stages);
  return {
    value,
    header: [...stages.map(([name, n]) => `${name};dur=${ms(n)}`), `sql;dur=${ms(timing.sqlMs)};desc="${timing.queries} queries"`, `db-connect;dur=${ms(timing.connectMs)}`, `total;dur=${ms(performance.now() - start)}`].join(", "),
    line: JSON.stringify({ perf: route, totalMs: ms(performance.now() - start), queries: timing.queries, sqlMs: ms(timing.sqlMs), connectMs: ms(timing.connectMs), stages: Object.fromEntries(stages.map(([name, n]) => [name, ms(n)])) }),
  };
}
