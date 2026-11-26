import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers/database.mjs";
import { eq } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { emailDeliveries } from "../server/db/schema.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser, openAdminTab } from "./helpers/browser.mjs";
import { demoCheckout } from "./fixtures/checkout.js";
assert.ok(process.env.TEST_DATABASE_URL, "Base de test dédiée requise.");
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
  assert.equal((await fetch(server.base + "/api/admin/emails")).status, 401);
  for (const engine of ["chromium", "webkit"]) {
    const identity = await loginShop(server.base, connection.db);
    browser = await launchBrowser(engine);
    const context = await browser.newContext({
      viewport: { width: engine === "chromium" ? 1440 : 390, height: 1000 },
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
    const [day] = await (
      await page.request.get(server.base + "/api/pickup/availability")
    ).json();
    const requestId = randomUUID();
    assert.equal(
      (
        await page.request.post(server.base + "/api/orders", {
          data: {
            ...demoCheckout,
            requestId,
            name: "Client notifications",
            phone: "0600000000",
            email: "client@example.test",
            date: day.date,
            slot: day.slots[0],
            consent: true,
            note: "",
            items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
          },
        })
      ).status(),
      201,
    );
    await page.goto(server.base + "/gestion");
    await openAdminTab(page, "notifications");
    const root = page.locator(".admin-emails");
    await root
      .getByText("Envois désactivés. Les notifications restent enregistrées.", {
        exact: true,
      })
      .waitFor();
    assert.ok((await root.locator("[data-email-state=queued]").count()) >= 2);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await mkdir(".playwright", { recursive: true });
    await page.screenshot({
      path: `.playwright/emails-${engine}.png`,
      fullPage: true,
    });
    const report = await (
      await page.request.get(server.base + "/api/admin/emails")
    ).json();
    const job = report.items[0];
    assert.equal(job.request, undefined);
    assert.equal(job.content, undefined);
    await connection.db
      .update(emailDeliveries)
      .set({ state: "unknown" })
      .where(eq(emailDeliveries.id, job.id));
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await root
      .getByText("À vérifier dans Brevo", { exact: true })
      .first()
      .waitFor();
    assert.equal(
      (
        await page.request.post(
          server.base + `/api/admin/emails/${job.id}/retry`,
        )
      ).status(),
      409,
    );
    assert.equal(
      await root.locator("[data-email-state=unknown] button").count(),
      0,
    );
    await root.getByRole("button", { name: "à vérifier", exact: true }).click();
    assert.equal(await root.locator("[data-email-state=queued]").count(), 0);
    assert.ok((await root.locator("[data-email-state=unknown]").count()) > 0);
    const search = root.getByRole("searchbox", {
      name: "Rechercher une notification",
    });
    await search.fill("aucune-reference-correspondante");
    await root
      .getByText("Aucune notification ne correspond à votre recherche.", {
        exact: true,
      })
      .waitFor();
    await search.fill("");
    await root.getByRole("button", { name: "toutes", exact: true }).click();
    await page.route("**/api/admin/emails", (route) =>
      route.fulfill({ status: 503, json: { message: "Test" } }),
    );
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await root.getByRole("alert").waitFor();
    assert.deepEqual(errors, []);
    console.log(
      `${engine}: notifications, accès privé, incertitude et erreur réseau validés`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
