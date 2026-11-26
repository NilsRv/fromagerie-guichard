import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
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
  assert.equal(
    (
      await fetch(
        server.base + "/api/admin/orders/" + randomUUID() + "/shortages",
      )
    ).status,
    401,
  );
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
    const requestId = randomUUID();
    const response = await page.request.post(server.base + "/api/orders", {
      data: {
        ...demoCheckout,
        requestId,
        name: `Client ${engine}`,
        email: "client@example.test",
        phone: "0600000000",
        date: day.date,
        slot: day.slots[0],
        consent: true,
        note: "",
        items: [{ id: "plateau", option: "4/5 personnes", quantity: 2 }],
      },
    });
    assert.equal(response.status(), 201);
    const { reference } = await response.json();
    await page.goto(server.base + "/gestion");
    const order = page.locator(".admin-order").filter({ hasText: reference });
    await order
      .getByRole("button", { name: `Consulter ${reference}`, exact: true })
      .click();
    await order
      .getByRole("button", { name: "Produits manquants", exact: true })
      .click();
    await order.getByRole("spinbutton").fill("1");
    await order
      .getByRole("textbox", { name: "motif communiqué au client" })
      .fill("Produit indisponible aujourd’hui.");
    await order
      .getByRole("button", { name: "Proposer le choix au client" })
      .click();
    const personal = order.getByRole("link", {
      name: "Ouvrir le choix client",
    });
    await personal.waitFor();
    const url = await personal.getAttribute("href");
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    // A customer opens their personal link without any boutique session.
    const customer = await browser.newContext({
      viewport: { width: engine === "chromium" ? 1440 : 390, height: 1000 },
    });
    const client = await customer.newPage();
    client.on("pageerror", (error) => errors.push(error.message));
    await client.goto(url);
    assert.equal(
      (
        await client.request.get(
          server.base + `/api/admin/orders/${requestId}/shortages`,
        )
      ).status(),
      401,
    );
    const choice =
      engine === "chromium" ? "un bon d’achat" : "un remboursement";
    await client.getByRole("button", { name: new RegExp(choice) }).click();
    await client
      .getByRole("checkbox", { name: "Je confirme ce choix." })
      .check();
    await client.getByRole("button", { name: "Confirmer mon choix" }).click();
    await client
      .getByRole("heading", { name: "votre choix est enregistré" })
      .waitFor();
    if (engine === "chromium") {
      await client.locator(".shortage-code").waitFor();
      const code = await client.locator(".shortage-code").textContent();
      const quote = await client.request.post(
        server.base + "/api/discounts/quote",
        {
          data: {
            code,
            items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
          },
        },
      );
      assert.equal(quote.status(), 200);
      assert.equal((await quote.json()).creditApplied, 35);
    } else
      await client
        .getByRole("heading", { name: "remboursement simulé", exact: true })
        .waitFor();
    await client.reload();
    await client
      .getByRole("heading", { name: "votre choix est enregistré" })
      .waitFor();
    assert.equal(
      await client.getByRole("button", { name: "Confirmer mon choix" }).count(),
      0,
    );
    assert.equal(
      await client.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await client.screenshot({
      path: `.playwright/shortage-${engine}.png`,
      fullPage: true,
    });
    await order.getByRole("button", { name: "Actualiser les manques" }).click();
    await order.getByText(/Choix :/).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      `${engine}: signalement boutique, choix client privé, crédit/remboursement simulé, rechargement et dimensions validés`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
