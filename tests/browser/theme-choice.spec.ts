import { test, expect, type Page } from "@playwright/test";

// A chosen theme applies at once and is saved behind it (lib/theme-choice.ts).
// Chosen in the introduction: a slow save, a refused one and three choices in
// a row. The account's theme is Flowplan's own again at the end.
const origin = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const background = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--bg").trim());

test("a theme shows at once, a refused one goes back, the last of several stays", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "One run covers it.");
  await page.request.post("/api/auth/demo", { headers: { origin } });
  await page.request.post("/api/command", { headers: { origin }, data: { action: "profile.onboarded" } });
  // What the server does with the next saves of a theme.
  let mode: "slow" | "refuse" = "slow";
  const saves: (string | null)[] = [];
  await page.route("**/api/command", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.action !== "theme.choose") return route.continue();
    saves.push(body.themeId ?? null);
    await new Promise((done) => setTimeout(done, 1500));
    if (mode === "refuse") return route.fulfill({ status: 500, json: { error: "Refused" } });
    await route.continue();
  });
  // No entrance animation to click into.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/#settings/appearance/introduction");
  await page.getByRole("button", { name: "Einführung starten" }).click();
  const themes = page.getByRole("dialog", { name: /^Willkommen bei / }).getByRole("radiogroup", { name: "Theme" });
  // The first theme is the instance's own, under whatever name it has.
  const first = themes.getByRole("radio").first();
  await expect(first).toBeChecked();
  const own = await background(page);

  // Refused: shown at once, then back to what was saved.
  mode = "refuse";
  await themes.getByRole("radio", { name: "Lagune" }).click();
  await expect(themes.getByRole("radio", { name: "Lagune" })).toBeChecked();
  expect(await background(page)).not.toBe(own);
  await expect.poll(() => background(page)).toBe(own);
  await expect(first).toBeChecked();

  // Three in a row: the last one applies and is what a reload brings.
  mode = "slow";
  saves.length = 0;
  const names = await themes.getByRole("radio").evaluateAll((list) => list.map((r) => r.closest("label")?.textContent?.trim() || ""));
  const others = names.slice(1, 4);
  for (const name of others) await themes.getByRole("radio", { name }).check();
  const chosen = await background(page);
  await expect.poll(() => saves.length, { timeout: 10_000 }).toBeGreaterThan(0);
  await page.waitForTimeout(4000);
  expect(saves.length).toBeLessThanOrEqual(2);
  expect(await background(page)).toBe(chosen);
  await page.reload();
  await expect.poll(() => background(page)).toBe(chosen);

  mode = "slow";
  await page.request.post("/api/command", { headers: { origin }, data: { action: "theme.choose", workspaceId: (await (await page.request.get("/api/bootstrap")).json()).workspace.id, themeId: null } });
});
