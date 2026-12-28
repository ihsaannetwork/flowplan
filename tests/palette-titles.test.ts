import assert from "node:assert/strict";
import test from "node:test";
import { titleHits } from "../lib/palette-titles";
import type { Page, Space } from "../lib/types";

const page = (id: string, title: string, extra: Partial<Page> = {}) =>
  ({ id, title, icon: "", space_id: "s", parent_id: null, kind: "document", updated_at: "2026-01-01", deleted_at: null, ...extra }) as Page;
const spaces = [{ id: "s" }, { id: "e", encrypted: 1 }] as (Space & { encrypted?: number })[];
const all = { kind: "all", space: "", sort: "relevance" } as const;
const ids = (query: string, pages: Page[], filters: Parameters<typeof titleHits>[3] = all) => titleHits(query, pages, spaces, filters).map((r) => r.id);

test("title hits: every word, accents folded, the closest title first", () => {
  const pages = [page("contains", "Our roadmap"), page("exact", "Roadmap"), page("start", "Roadmap 2027"), page("cafe", "Café"), page("other", "Notes")];
  assert.deepEqual(ids("roadmap", pages), ["exact", "start", "contains"]);
  assert.deepEqual(ids("map road", pages).sort(), ["contains", "exact", "start"]);
  assert.deepEqual(ids("cafe", pages), ["cafe"]);
});

test("title hits: what the server may hide is left to the server", () => {
  const pages = [
    page("journal", "Secret diary", { kind: "journal" }),
    page("below", "Secret below", { parent_id: "journal" }),
    page("day", "Secret day", { journal_date: "2026-01-02" }),
    page("encrypted", "Secret plan", { space_id: "e" }),
    page("archived", "Secret old", { archived_at: "2026-01-01" }),
    page("synced", "Secret block", { synced: 1 }),
    page("flow", "Secret flow", { kind: "workflow" }),
  ];
  assert.deepEqual(ids("secret", pages), []);
});

test("title hits: filters apply, operators and other orders wait for the server", () => {
  const pages = [page("doc", "Plan"), page("db", "Plan", { kind: "database" })];
  assert.deepEqual(ids("plan", pages, { ...all, kind: "database" }), ["db"]);
  assert.deepEqual(ids("plan", pages, { ...all, kind: "comment" }), []);
  assert.deepEqual(ids("plan", pages, { ...all, space: "other" }), []);
  assert.deepEqual(ids("plan", pages, { ...all, sort: "edited" }), []);
  for (const query of ["#plan", "title:plan", "plan OR x", "plan -x", "> plan", " "]) assert.deepEqual(ids(query, pages), [], query);
});
