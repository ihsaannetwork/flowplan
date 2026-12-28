// The cheap change check of instances without the live signal (#3): what
// moves the stamp, and when a tab loads again (lib/change-watch.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { changeWatch, ownChange, type StampMessage } from "../lib/change-watch";

process.env.FLOWPLAN_DATA_DIR = mkdtempSync(join(tmpdir(), "flowplan-change-check-"));
const { run, id } = await import("../lib/db");
const { createWorkspace } = await import("../lib/seed");
const { changeStamp, noteChange } = await import("../lib/change-check");

async function account(name: string) {
  const uid = id();
  await run("INSERT INTO users(id,subject,name,email) VALUES(?,?,?,?)", uid, uid, name, `${name}@example.test`);
  return uid;
}

test("the stamp stays until something was written for it", async () => {
  const owner = await account("stamp-owner"),
    other = await account("stamp-other");
  const wid = await createWorkspace(owner, "Stamp");
  const first = await changeStamp(owner, wid);
  assert.equal(await changeStamp(owner, wid), first);
  await noteChange();
  const second = await changeStamp(owner, wid);
  assert.notEqual(second, first);
  // A membership moves the rights version by its trigger, without noteChange().
  await run("INSERT INTO members(workspace_id,user_id,role) VALUES(?,?,?)", wid, other, "editor");
  const third = await changeStamp(owner, wid);
  assert.notEqual(third, second);
  await run("DELETE FROM members WHERE workspace_id=? AND user_id=?", wid, other);
  assert.notEqual(await changeStamp(owner, wid), third);
  assert.notEqual(await changeStamp(other, wid), await changeStamp(owner, wid));
});

function tab(start = "me|1") {
  const state = { stamp: start, seen: start as string | undefined, refreshes: 0, fail: 0, ready: true, stale: false, clock: 0, sent: [] as StampMessage[] };
  const watch = changeWatch({
    workspaceId: "w",
    seen: () => state.seen,
    noteSeen: (s) => void (state.seen = s),
    fetchStamp: async () => {
      if (state.fail) throw Object.assign(new Error("no"), { status: state.fail });
      return state.stamp;
    },
    refresh: async () => void state.refreshes++,
    ready: () => state.ready,
    stale: () => state.stale,
    publish: (m) => void state.sent.push(m),
    now: () => state.clock,
    interval: 10_000,
  });
  return { state, watch };
}

test("an unchanged workspace is never loaded again", async () => {
  const { state, watch } = tab();
  for (let i = 0; i < 30; i++) {
    state.clock += 10_000;
    await watch.check();
  }
  assert.equal(state.refreshes, 0);
});

test("a change loads once; a busy tab waits; errors and lost access", async () => {
  const { state, watch } = tab();
  state.stamp = "me|2";
  state.ready = false;
  await watch.check();
  assert.equal(state.refreshes, 0);
  state.ready = true;
  await watch.check();
  await watch.check();
  assert.equal(state.refreshes, 1);
  state.fail = 500;
  await watch.check();
  assert.equal(state.refreshes, 1);
  state.fail = 403;
  await watch.check();
  assert.equal(state.refreshes, 2);
  state.fail = 0;
  state.stale = true;
  await watch.check();
  assert.equal(state.refreshes, 3);
});

test("another tab's answer is used, another account's or workspace's is not", async () => {
  const { state, watch } = tab();
  await watch.hear({ workspaceId: "other", stamp: "me|2" });
  await watch.hear({ workspaceId: "w", stamp: "you|2" });
  assert.equal(state.refreshes, 0);
  await watch.hear({ workspaceId: "w", stamp: "me|2" });
  assert.equal(state.refreshes, 1);
  state.stamp = "me|3";
  await watch.check();
  assert.equal(state.refreshes, 1, "just heard of: not asked again");
  state.clock += 10_000;
  await watch.check();
  assert.equal(state.refreshes, 2);
});

test("a tab's own write is not loaded again, someone else's in between is", async () => {
  const owner = await account("own-write");
  const wid = await createWorkspace(owner, "Own");
  await noteChange();
  const seen = await changeStamp(owner, wid);
  const mine = await noteChange();
  assert.equal(ownChange(seen, mine), await changeStamp(owner, wid));
  await noteChange();
  const later = await noteChange();
  assert.notEqual(ownChange(await changeStamp(owner, wid), later + 5), "");
  assert.equal(ownChange(seen, later), seen);
});

test("a save scoped to one workspace moves only that workspace's tabs", async () => {
  const workspace = async (name: string) => {
    const uid = await account(name);
    return { uid, wid: await createWorkspace(uid, name) };
  };
  const one_ = await workspace("scoped-one"),
    two = await workspace("scoped-two");
  const first = await changeStamp(one_.uid, one_.wid),
    other = await changeStamp(two.uid, two.wid);
  await noteChange(one_.wid);
  assert.notEqual(await changeStamp(one_.uid, one_.wid), first);
  assert.equal(await changeStamp(two.uid, two.wid), other);
  // A notification for someone reaches their tab whatever the workspace.
  await run("INSERT INTO notifications(id,user_id,page_id,body,kind) VALUES(?,?,?,?,?)", id(), two.uid, null, "hello", "mention");
  assert.notEqual(await changeStamp(two.uid, two.wid), other);
});
