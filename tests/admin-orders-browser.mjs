import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "./helpers/database.mjs";
import { createDatabase } from "../server/db/client.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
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
    page.on("pageerror", (error) => errors.push(error.message));
    const [day] = await (
      await page.request.get(server.base + "/api/pickup/availability")
    ).json();
    const name = `Client ${engine}`;
    const response = await page.request.post(server.base + "/api/orders", {
      data: {
        ...demoCheckout,
        requestId: randomUUID(),
        name,
        email: "client@example.test",
        phone: "0600000000",
        date: day.date,
        slot: day.slots[0],
        consent: true,
        note: "Précision pour le retrait",
        items: [{ id: "plateau", option: "4/5 personnes", quantity: 2 }],
      },
    });
    assert.equal(response.status(), 201);
    const { reference } = await response.json();
    await page.goto(server.base + "/gestion");
    const root = page.locator(".admin-orders-workspace");
    const search = root.getByRole("searchbox", {
      name: "Rechercher une commande",
    });
    await search.fill(name);
    const order = root.locator(".admin-order");
    assert.equal(await order.count(), 1);
    assert.match(await order.textContent(), new RegExp(reference));
    const expand = order.getByRole("button", {
      name: `Consulter ${reference}`,
    });
    assert.equal(await expand.getAttribute("aria-expanded"), "false");
    await expand.click();
    await order
      .getByText("Précision pour le retrait", { exact: true })
      .waitFor();
    await order
      .getByRole("link", { name: "client@example.test", exact: true })
      .waitFor();
    const status = order.getByRole("combobox", { name: `Statut ${reference}` });
    await status.selectOption("Prête");
    await page.locator(".cart-toast").getByRole("status").waitFor();
    await root.getByRole("button", { name: /^prêtes/ }).click();
    assert.equal(await order.count(), 1);
    await root.getByRole("button", { name: /^à préparer/ }).click();
    await root
      .getByText("Aucune commande ne correspond à votre recherche.", {
        exact: true,
      })
      .waitFor();
    await root.getByRole("button", { name: /^toutes/ }).click();
    await search.fill(reference);
    await expand.click();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({
      path: `.playwright/admin-orders-${engine}.png`,
      fullPage: true,
    });
    await page.reload();
    await root
      .getByRole("searchbox", { name: "Rechercher une commande" })
      .fill(reference);
    assert.equal(
      await root
        .getByRole("combobox", { name: `Statut ${reference}` })
        .inputValue(),
      "Prête",
    );
    assert.deepEqual(errors, []);
    console.log(
      `${engine}: recherche, filtres, détails, statut enregistré et affichage responsive validés`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
