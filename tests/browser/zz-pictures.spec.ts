import { test, type Page } from "@playwright/test";
import { recordAction } from "./phone-record";

// Pictures of the changed interface to look at. Not for main.
const origin = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
for (const scheme of ["light", "dark"] as const)
  test.describe(scheme, () => {
    test.use({ colorScheme: scheme });
    test(`pictures ${scheme}`, async ({ page }, info) => {
      test.setTimeout(170_000);
      page.setDefaultTimeout(12_000);
      const shot = async (name: string) => {
        await page.waitForTimeout(700);
        await info.attach(`${name}--${info.project.name}-${scheme}`, { body: await page.screenshot(), contentType: "image/png" });
      };
      // One picture that fails must not cost the others.
      const step = async (name: string, run: () => Promise<unknown>) => {
        try { await run(); } catch (e) { console.log(`PICTURE ${name} ${info.project.name} ${scheme}: ${String(e).slice(0, 300)}`); }
        await shot(name);
      };
      await page.addInitScript(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => {} } }));
      const post = async (p: Page, data: Record<string, unknown>) => (await p.request.post("/api/command", { headers: { origin }, data })).json();
      await page.request.post("/api/auth/demo", { headers: { origin } });
      await post(page, { action: "profile.onboarded" });
      await post(page, { action: "profile.settingsLevel", level: "expert" });
      const boot = await (await page.request.get("/api/bootstrap")).json();
      const base = { action: "page.create", workspaceId: boot.workspace.id, spaceId: boot.spaces[0].id };
      const doc = await post(page, { ...base, kind: "document", title: "Reisebericht" });
      const db = await post(page, { ...base, kind: "database", title: "Messen" });
      const read = await (await page.request.get(`/api/pages/${db.id}`)).json();
      await post(page, { action: "database.update", pageId: db.id, version: read.database.version, fields: [{ id: "title", name: "Name", type: "text" }, { id: "status", name: "Status", type: "select", options: ["Offen", "Fertig"] }], views: [{ id: "g", name: "Galerie", type: "gallery", filters: [], sorts: [], gallery: { cover: "record", fit: "cover", size: "medium" } }] });
      await post(page, { action: "row.create", pageId: db.id, cells: { title: "Messestand", status: "Offen" } });

      await page.goto(`/#page=${doc.id}`);
      await step("menu", async () => { await page.getByRole("button", { name: "Seitenaktionen" }).last().click(); });
      await page.keyboard.press("Escape");
      await step("menu-reading", async () => {
        if (info.project.name === "desktop") {
          await page.getByRole("button", { name: /^Lesemodus/ }).first().click();
          await page.getByRole("button", { name: "Seitenaktionen" }).last().click();
        } else {
          await page.getByRole("button", { name: "Seitenaktionen" }).last().click();
          await page.waitForTimeout(500);
          await page.getByText("Mehr …", { exact: true }).click();
          await shot("menu-more");
          await page.getByText(/^Lesemodus/).last().click();
          await page.waitForTimeout(600);
          await page.getByRole("button", { name: "Seitenaktionen" }).last().click();
        }
      });
      await page.goto("/#home");
      await page.goto(`/#page=${db.id}`);
      await step("record", async () => { await page.locator(".record-card", { hasText: "Messestand" }).click(); await page.getByRole("dialog", { name: "Eintrag", exact: true }).waitFor(); });
      await step("record-reading", () => recordAction(page, page.getByRole("dialog", { name: "Eintrag", exact: true }), "Lesemodus"));
      await page.goto("/#home");
      await post(page, { action: "page.update", pageId: doc.id, patch: { locked: true } });
      await page.goto(`/#page=${doc.id}`);
      await page.reload();
      await step("locked-menu", async () => { await page.getByRole("button", { name: "Seitenaktionen" }).last().click(); });
      await page.goto("/#settings/api");
      await page.reload();
      await step("copied", async () => { const b = page.locator(".confirm-button").first(); await b.scrollIntoViewIfNeeded(); await b.click(); });
      await page.goto("/#settings/workspace");
      await step("saved", async () => { const f = page.getByRole("textbox", { name: "Name" }).first(); await f.fill(`Mein Bereich ${info.project.name} ${scheme}`); await page.getByRole("button", { name: "Speichern", exact: true }).first().click(); });
    });
  });
