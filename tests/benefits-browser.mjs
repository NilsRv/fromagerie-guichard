import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "./helpers/database.mjs";
import { createDatabase } from "../server/db/client.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser, openAdminTab } from "./helpers/browser.mjs";
import { demoCheckout } from "./fixtures/checkout.js";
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
  await mkdir(".playwright", { recursive: true });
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
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(server.base + "/gestion");
    await openAdminTab(page, "bons et promos");
    const root = page.locator(".admin-benefits"),
      editor = root.locator(".admin-benefit-editor");
    await root
      .getByRole("button", { name: "Créer un bon", exact: true })
      .click();
    const label = `Cadeau ${engine} ${randomUUID().slice(0, 8)}`;
    await editor.getByLabel("libellé", { exact: true }).fill(label);
    await editor.getByLabel("montant du bon (€)").fill("50");
    await page.waitForFunction(() =>
      [...document.querySelectorAll("button")].some(
        (button) =>
          button.textContent.trim() === "commandes" && button.disabled,
      ),
    );
    assert.equal(
      await page
        .getByRole("button", {
          name: "commandes",
          exact: true,
          includeHidden: true,
        })
        .isDisabled(),
      true,
    );
    await page.route("**/api/admin/benefits/issue", async (route) => {
      await route.fetch();
      await route.abort("failed");
    });
    await editor.getByRole("button", { name: "Créer", exact: true }).click();
    await editor
      .getByRole("button", { name: "Vérifier l’enregistrement" })
      .waitFor();
    await page.unroute("**/api/admin/benefits/issue");
    await editor
      .getByRole("button", { name: "Vérifier l’enregistrement" })
      .click();
    await root.locator(".admin-benefit-code code").waitFor();
    const code = await root.locator(".admin-benefit-code code").textContent();
    assert.match(code, /^BG-/);
    const rows = root
      .locator(".admin-benefit-list")
      .getByRole("button", { name: new RegExp(label) });
    assert.equal(await rows.count(), 1);
    const day = (
      await (await fetch(server.base + "/api/pickup/availability")).json()
    )[0];
    const placed = await fetch(server.base + "/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...demoCheckout,
        requestId: randomUUID(),
        name: "Client navigateur",
        email: "client@example.test",
        phone: "0600000000",
        date: day.date,
        slot: day.slots[0],
        note: "",
        consent: true,
        discountCode: code,
        items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
      }),
    });
    assert.equal(placed.status, 201);
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await rows.click();
    await editor.getByText("Utilisation", { exact: false }).waitFor();
    assert.match(
      await editor.locator(".admin-benefit-details").textContent(),
      /15/,
    );
    await editor.getByRole("button", { name: "Désactiver ce bon" }).click();
    await page.locator(".cart-toast").getByRole("status").waitFor();
    await rows.click();
    await editor.getByRole("button", { name: "Réactiver ce bon" }).waitFor();
    await root.getByRole("button", { name: /codes promo/ }).click();
    await root
      .getByRole("button", { name: "Créer un code promo", exact: true })
      .click();
    const promoCode = `TEST-${randomUUID().slice(0, 8)}`.toUpperCase();
    await editor.getByLabel("libellé", { exact: true }).fill(`Offre ${engine}`);
    await editor.getByLabel("code", { exact: true }).fill(promoCode);
    await editor.getByLabel("pourcentage (%)", { exact: true }).fill("10");
    await editor.getByLabel(/nombre d’utilisations maximum/).fill("2");
    await editor.getByRole("button", { name: "Créer", exact: true }).click();
    await root
      .locator(".admin-benefit-list")
      .getByRole("button", { name: new RegExp(promoCode) })
      .click();
    await editor.getByRole("checkbox", { name: "code actif" }).uncheck();
    await editor
      .getByRole("button", { name: "Enregistrer", exact: true })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();
    assert.equal(
      (
        await fetch(server.base + "/api/discounts/quote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code: promoCode,
            items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
          }),
        })
      ).status,
      400,
    );
    await root
      .locator(".admin-benefit-list")
      .getByRole("button", { name: new RegExp(promoCode) })
      .click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `.playwright/benefits-${engine}.png`,
      fullPage: true,
    });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    await browser.close();
    browser = undefined;
    console.log(
      `${engine} : création et reprise sans doublon, solde, historique, désactivation et promotions validés.`,
    );
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
