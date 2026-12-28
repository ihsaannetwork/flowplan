// The browser tab's title (#1083, lib/tab-title.ts): what is open with the
// workspace or "Flowplan", the untitled fallback, only the space's name in
// end-to-end encrypted spaces, long titles shortened.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clip, TAB_TITLE_MAX, tabTitle } from "@/lib/tab-title";

const one = { workspaceName: "Team", multipleWorkspaces: false, untitled: "Untitled", encryptedSpace: "Encrypted space" };
const many = { ...one, multipleWorkspaces: true };

test("a page's title with Flowplan, or with the workspace when there are several", () => {
  assert.equal(tabTitle({ kind: "page", title: "Roadmap" }, one), "Roadmap · IHSAAN Workspace");
  assert.equal(tabTitle({ kind: "page", title: "Roadmap" }, many), "Roadmap · Team");
  assert.equal(tabTitle({ kind: "view", name: "Inbox" }, many), "Inbox · Team");
});

test("nothing open keeps the default title", () => {
  assert.equal(tabTitle(null, one), null);
  assert.equal(tabTitle({ kind: "view", name: "  " }, one), null);
});

test("untitled pages and records use the localised fallback", () => {
  assert.equal(tabTitle({ kind: "page", title: "" }, one), "Untitled · IHSAAN Workspace");
  assert.equal(tabTitle({ kind: "page", title: "  \n " }, { ...one, untitled: "Ohne Titel" }), "Ohne Titel · IHSAAN Workspace");
});

test("titles become one line", () => {
  assert.equal(tabTitle({ kind: "page", title: " Call\nnotes  today " }, one), "Call notes today · IHSAAN Workspace");
});

test("encrypted spaces show only the space's name, never the page's title", () => {
  const title = tabTitle({ kind: "page", encrypted: true, spaceName: "Diary" }, many);
  assert.equal(title, "Diary · Team");
  assert.equal(tabTitle({ kind: "page", encrypted: true, spaceName: "" }, one), "Encrypted space · IHSAAN Workspace");
});

test("long titles are shortened to the limit", () => {
  const title = tabTitle({ kind: "page", title: "x".repeat(200) }, one)!;
  assert.equal([...title].length, TAB_TITLE_MAX);
  assert.ok(title.endsWith("… · IHSAAN Workspace"));
  const named = tabTitle({ kind: "page", title: "y".repeat(200) }, { ...many, workspaceName: "w".repeat(100) })!;
  assert.ok([...named].length <= TAB_TITLE_MAX);
  assert.ok(named.includes("…"));
  // A title just within the limit stays whole.
  const fits = "z".repeat(TAB_TITLE_MAX - " · IHSAAN Workspace".length);
  assert.equal(tabTitle({ kind: "page", title: fits }, one), `${fits} · IHSAAN Workspace`);
});

test("shortening keeps emoji whole", () => {
  assert.equal(clip("😀😀😀😀", 3), "😀😀…");
  assert.equal(clip("short", 10), "short");
});
