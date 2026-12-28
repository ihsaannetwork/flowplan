import assert from "node:assert/strict";
import test from "node:test";
import { createSwrCache } from "../lib/swr-cache";
import { createViewCache } from "../lib/view-cache";

const setup = () => {
  const swr = createSwrCache();
  swr.scope("ada");
  return { swr, views: createViewCache(() => swr) };
};

test("a kept list comes back for the same request only", () => {
  const { views } = setup();
  views.keep("/api/tasks?workspace=w", []);
  assert.deepEqual(views.get("/api/tasks?workspace=w"), []);
  assert.equal(views.get("/api/tasks?workspace=other"), undefined);
});

test("another account sees nothing kept", () => {
  const { swr, views } = setup();
  views.keep("k", 1);
  swr.scope("bob");
  assert.equal(views.get("k"), undefined);
});

test("lost access drops the kept lists, new pages do not", () => {
  const { swr, views } = setup();
  swr.set("page:a", 1, { policy: "memory" });
  views.access("w|member", ["a", "b"]);
  views.keep("k", 1);
  views.access("w|member", ["a", "b", "c"]);
  assert.equal(views.get("k"), 1);
  views.access("w|member", ["a", "c"]);
  assert.equal(views.get("k"), undefined);
  views.keep("k", 2);
  views.access("w|viewer", ["a", "c"]);
  assert.equal(views.get("k"), undefined);
  assert.equal(swr.get("page:a")?.value, 1);
});
