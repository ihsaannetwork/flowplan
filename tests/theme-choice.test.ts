// A theme applies at once and is saved behind it (#1, lib/theme-choice.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { localBootTheme, rememberThemes, themeChooser } from "../lib/theme-choice";
import { CLEAR_THEME, LAGOON_THEME } from "../lib/ui-theme";
import type { BootTheme } from "../lib/ui-themes-server";

const start: BootTheme = { id: "flowplan", source: "default", theme: null, choice: null, workspaceDefault: null, background: null, fonts: [] };
const tick = () => new Promise((done) => setImmediate(done));

function setup(initial = start) {
  let shown = initial;
  const sent: (string | null)[] = [];
  const answers: { resolve: () => void; reject: (e: Error) => void }[] = [];
  const chooser = themeChooser<BootTheme>({
    current: () => shown,
    apply: (theme) => void (shown = theme),
    send: (choice) => {
      sent.push(choice);
      const result = localBootTheme(shown, choice)!;
      return new Promise((resolve, reject) => answers.push({ resolve: () => resolve(result), reject }));
    },
  });
  return { chooser, sent, answers, shown: () => shown };
}

test("a choice applies before the server answered", () => {
  const { chooser, shown } = setup();
  void chooser.choose("clear");
  assert.equal(shown().theme, CLEAR_THEME);
  assert.equal(shown().source, "person");
  assert.equal(chooser.busy(), true);
});

test("A, B, C in quick succession: the latest is shown and saved, B is never sent", async () => {
  const { chooser, sent, answers, shown } = setup();
  const all = [chooser.choose("clear"), chooser.choose("lagoon"), chooser.choose("atelier")];
  assert.equal(shown().id, "atelier");
  await tick();
  assert.deepEqual(sent, ["atelier"]);
  answers[0].resolve();
  await Promise.all(all);
  assert.equal(shown().id, "atelier");
  assert.equal(chooser.busy(), false);
});

test("an older answer does not undo a newer choice; a refusal returns to the confirmed one", async () => {
  const { chooser, sent, answers, shown } = setup();
  const first = chooser.choose("clear");
  await tick();
  const second = chooser.choose("lagoon");
  answers[0].resolve();
  await first;
  assert.equal(shown().theme, LAGOON_THEME);
  await tick();
  assert.deepEqual(sent, ["clear", "lagoon"]);
  answers[1].reject(new Error("refused"));
  await assert.rejects(second, /refused/);
  assert.equal(shown().id, "clear");
});

test("the workspace's default, and custom themes once known", () => {
  const custom = { ...CLEAR_THEME, name: { en: "Own" } };
  assert.equal(localBootTheme(start, "11111111-1111-4111-8111-111111111111"), null);
  rememberThemes([{ id: "11111111-1111-4111-8111-111111111111", scope: "user", theme: custom }]);
  assert.equal(localBootTheme(start, "11111111-1111-4111-8111-111111111111")!.theme, custom);
  const withDefault = { ...start, workspaceDefault: "lagoon" };
  const applied = localBootTheme(withDefault, null)!;
  assert.equal(applied.id, "lagoon");
  assert.equal(applied.source, "workspace");
});
