// What every page, the sign-in first of all, has to load before it shows (#4):
// the root layout's styles stay few, everything else comes with the pages that
// use it (app/product-styles.ts).
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import test from "node:test";

const EVERY_PAGE = ["palette", "globals", "mobile-ux", "instance-move", "brand-mark", "confirm-dialog", "desktop-chrome", "branding", "ui-kit"];
// Source bytes of those files together; the built CSS is smaller.
const BUDGET = 1_340_000;

const imports = (file: string) => [...readFileSync(file, "utf8").matchAll(/^import "([^"]+)";$/gm)].map((m) => m[1]);

test("the root layout carries only the styles every page needs, within the budget", () => {
  const styles = imports("app/layout.tsx").filter((spec) => spec.endsWith(".css"));
  assert.deepEqual(styles, EVERY_PAGE.map((name) => `./${name}.css`));
  const bytes = styles.reduce((sum, spec) => sum + statSync(join("app", spec)).size, 0);
  assert.ok(bytes <= BUDGET, `${bytes} bytes of styles on every page, budget ${BUDGET}`);
});

test("every page that shows more than the sign-in imports the other styles", () => {
  const pages = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name === "page.tsx" ? [join(dir, e.name)] : []));
  // "/" and "/login" show the sign-in; signed in, "/" brings the workspace.
  for (const page of pages("app").filter((p) => p !== "app/page.tsx" && p !== "app/login/page.tsx")) {
    const spec = relative(dirname(page), "app/product-styles");
    assert.ok(imports(page).includes(spec.startsWith(".") ? spec : `./${spec}`), `${page} lacks the product styles`);
  }
  for (const component of ["components/workspace-app.tsx", "components/start-capture.tsx"])
    assert.ok(imports(component).includes("@/app/product-styles"), component);
});

// The styles of single views and the dialogs behind an action stay out of
// what every signed-in page loads first (#4).
test("view styles and action dialogs load with their view", () => {
  const shared = imports("app/product-styles.ts");
  for (const sheet of ["whiteboard-diagrams", "whiteboard-board", "whiteboard-facilitation", "whiteboard-racks", "whiteboard-draw", "notebook-panels", "notebook-text-style", "notebook-tape", "study", "admin-monitoring"])
    assert.ok(!shared.includes(`./${sheet}.css`), `${sheet}.css is back in the shared styles`);
  const shell = readFileSync("components/workspace-app.tsx", "utf8");
  for (const dialog of ["print-dialog", "move-page-dialog"]) assert.ok(!new RegExp(`from "\\./${dialog}"`).test(shell), `${dialog} is imported with the shell`);
});
