import assert from "node:assert/strict";
import { launchBrowser } from "./helpers/browser.mjs";
import { startTestServer } from "./helpers/server.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 950 },
        reducedMotion: "reduce",
      });
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.route("**/api/catalog", (route) =>
        route.fulfill({ json: { revision: 1, products: [null], extras: [] } }),
      );
      await page.goto(server.base + "/plateaux");
      await page
        .getByRole("button", { name: "Réessayer", exact: true })
        .waitFor();
      assert.equal(await page.locator(".plateau-form").count(), 0);
      await page.unroute("**/api/catalog");
      await page
        .getByRole("button", { name: "Réessayer", exact: true })
        .click();
      await page.locator(".plateau-form").waitFor();
      await page
        .getByRole("button", { name: "Ajouter au panier", exact: true })
        .click();
      await page.locator(".cart-toast").waitFor();
      await page.goto(server.base + "/commande");
      for (const [id, value] of Object.entries({
        "customer-name": "Client contrat",
        "customer-email": "test@example.com",
        "customer-phone": "0612345678",
        "billing-address": "18 rue Guichard",
        "billing-postal-code": "94230",
        "billing-city": "Cachan",
      }))
        await page.locator(`#${id}`).fill(value);
      await page.locator("#customer-consent").check();
      let accepted;
      await page.route("**/api/orders", async (route) => {
        const response = await route.fetch();
        accepted = await response.json();
        // The server saved the order, but the client receives an incomplete response.
        await route.fulfill({
          response,
          json: { reference: accepted.reference },
        });
      });
      const submit = page.getByRole("button", {
        name: "Confirmer et payer ma commande",
        exact: true,
      });
      await submit.click();
      await page
        .getByRole("alert")
        .filter({ hasText: "La confirmation n’a pas pu être vérifiée" })
        .waitFor();
      assert.equal(await page.locator(".receipt").count(), 0);
      assert.equal(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("guichard-cart")).length,
        ),
        1,
      );
      assert.equal(accepted.items[0].unitPrice, 35);
      await page.unroute("**/api/orders");
      await submit.click();
      await page.locator(".receipt").waitFor();
      assert.equal(
        await page.locator(".receipt > .eyebrow").innerText(),
        accepted.reference,
      );
      assert.match(await page.locator(".order-total dd").innerText(), /35/);
      assert.equal(
        await page.evaluate(
          () => JSON.parse(localStorage.getItem("guichard-cart")).length,
        ),
        0,
      );
      assert.deepEqual(errors, []);
      console.log(
        `PASS ${engine}: catalogue invalide, reprise sans perte du panier ni doublon après confirmation incomplète.`,
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
