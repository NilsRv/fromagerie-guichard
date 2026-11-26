import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { demoCheckout } from "./fixtures/checkout.js";
import { migrate } from "./helpers/database.mjs";
import { createDatabase } from "../server/db/client.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser, openAdminTab } from "./helpers/browser.mjs";
assert.ok(process.env.TEST_DATABASE_URL, "Base jetable dédiée requise.");
const connection = createDatabase(process.env.TEST_DATABASE_URL);
let server, browser;
try {
  await migrate(connection.db, {
    migrationsFolder: fileURLToPath(
      new URL("../server/db/migrations", import.meta.url),
    ),
  });
  server = await startTestServer({
    databaseUrl: process.env.TEST_DATABASE_URL,
  });
  const identity = await loginShop(server.base, connection.db);
  const [day] = await (
    await fetch(server.base + "/api/pickup/availability")
  ).json();
  const order = await fetch(server.base + "/api/orders", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...demoCheckout,
      requestId: randomUUID(),
      date: day.date,
      slot: day.slots[0],
      name: "Camille Martin",
      email: "camille@example.test",
      phone: "0612345678",
      consent: true,
      note: "",
      items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
    }),
  });
  assert.equal(order.status, 201, await order.text());
  await mkdir(".playwright/responsive", { recursive: true });
  for (const engine of ["chromium", "webkit"]) {
    browser = await launchBrowser(engine);
    for (const width of [320, 390, 768]) {
      const context = await browser.newContext({
        viewport: { width, height: 844 },
        hasTouch: true,
        isMobile: true,
        reducedMotion: "reduce",
      });
      await context.addCookies(
        identity
          .headers()
          .Cookie.split("; ")
          .map((pair) => {
            const at = pair.indexOf("=");
            return {
              name: pair.slice(0, at),
              value: pair.slice(at + 1),
              url: server.base,
            };
          }),
      );
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.goto(server.base + "/gestion");
      for (const tab of [
        "commandes",
        "créneaux",
        "catalogue",
        "notifications",
        "bons et promos",
      ]) {
        await openAdminTab(page, tab);
        await page.locator("main section[aria-busy=false]").first().waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
          `${engine} ${width} ${tab} déborde`,
        );
        if (engine === "chromium")
          await page.screenshot({
            path: `.playwright/responsive/admin-${tab}-${width}.png`,
            fullPage: true,
          });
      }
      await page
        .getByRole("button", { name: "Créer un bon", exact: true })
        .tap();
      const fields = await page
        .locator(".admin-benefit-editor input:not([type=checkbox])")
        .evaluateAll((elements) =>
          elements
            .filter(
              (e) =>
                e.getBoundingClientRect().width &&
                parseFloat(getComputedStyle(e).fontSize) < 16,
            )
            .map((e) => e.id),
        );
      assert.deepEqual(fields, [], "Pas de zoom iOS dans la gestion");
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
      );
      await openAdminTab(page, "catalogue");
      await page.getByRole("tab", { name: "photographie", exact: true }).tap();
      const photos = page.locator(".catalog-photo-order li");
      const original = await photos.first().boundingBox();
      while ((await photos.count()) > 1) {
        await photos
          .last()
          .getByRole("button", { name: "Retirer", exact: true })
          .tap();
      }
      const single = await photos.first().boundingBox();
      assert.ok(
        Math.abs(original.width - single.width) < 1,
        "Une photo seule garde la largeur de sa colonne",
      );
      await page
        .getByRole("button", { name: "Annuler les modifications", exact: true })
        .tap();
      assert.deepEqual(errors, []);
      await context.close();
      console.log(`${engine} ${width}px : les cinq onglets de gestion validés`);
    }
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
