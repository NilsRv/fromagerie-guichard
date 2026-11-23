import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../server/db/client.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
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
    await page.goto(server.base + "/gestion");
    await page.getByRole("button", { name: "catalogue", exact: true }).click();
    const root = page.locator(".admin-catalog");
    await root.getByRole("button", { name: /Le plateau de fromages/ }).click();
    const editor = root.locator(".admin-catalog-editor");
    const price = editor
      .locator(".admin-catalog-variant")
      .filter({
        has: page.getByRole("heading", { name: "4/5 personnes", exact: true }),
      })
      .getByRole("textbox", { name: "prix (€)", exact: true });
    await price.fill(engine === "chromium" ? "37,50" : "38,50");
    await editor
      .getByRole("checkbox", { name: "Disponible à la commande", exact: true })
      .check();
    // Server commits, client loses response: replay the same mutation rather than save twice.
    await page.route("**/api/admin/catalog/products/plateau", async (route) => {
      await route.fetch();
      await route.abort("failed");
    });
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await editor
      .getByRole("button", { name: "Vérifier l’enregistrement" })
      .waitFor();
    await page.unroute("**/api/admin/catalog/products/plateau");
    await editor
      .getByRole("button", { name: "Vérifier l’enregistrement" })
      .click();
    await root.getByRole("status").waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    const customer = await browser.newContext({
      viewport: { width: engine === "chromium" ? 1440 : 390, height: 1000 },
    });
    const client = await customer.newPage();
    client.on("pageerror", (error) => errors.push(error.message));
    await client.goto(server.base + "/plateaux");
    const currentPrice = engine === "chromium" ? 37.5 : 38.5;
    assert.match(
      await client.locator(".plateau-price").textContent(),
      new RegExp(String(currentPrice).replace(".", ",")),
    );
    await client
      .getByRole("button", { name: "Ajouter au panier", exact: true })
      .click();
    await page.bringToFront();
    await editor
      .getByRole("checkbox", { name: "Disponible à la commande", exact: true })
      .uncheck();
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await root.getByRole("status").waitFor();
    await client.bringToFront();
    const refresh = client.waitForResponse((response) =>
      response.url().endsWith("/api/catalog"),
    );
    await client.evaluate(() => window.dispatchEvent(new Event("focus")));
    await refresh;
    await client.waitForFunction(
      () => document.querySelector(".plateau-add")?.disabled,
    );
    await client
      .getByRole("button", { name: /panier/i })
      .first()
      .click();
    await client
      .locator(".cart-dialog")
      .getByRole("button", { name: "Préparer mon retrait" })
      .waitFor();
    assert.equal(
      await client
        .locator(".cart-dialog")
        .getByRole("button", { name: "Préparer mon retrait" })
        .isDisabled(),
      true,
    );
    await client.getByRole("button", { name: "Fermer le panier" }).click();
    await page.bringToFront();
    await editor
      .getByRole("checkbox", { name: "Disponible à la commande", exact: true })
      .check();
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await root.getByRole("status").waitFor();
    await root
      .getByRole("button", { name: "Accompagnements", exact: true })
      .click();
    await root
      .locator(".admin-catalog-list")
      .getByRole("button", { name: /Charcuterie/ })
      .click();
    await editor
      .getByRole("textbox", { name: "supplément (€) · vide si à confirmer" })
      .fill("3,20");
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await root.getByRole("status").waitFor();
    await client.bringToFront();
    await client.reload();
    await client.getByRole("radio", { name: "dînatoire", exact: true }).check();
    await client.getByRole("checkbox", { name: /Charcuterie/ }).check();
    assert.match(
      await client.locator(".plateau-price").textContent(),
      new RegExp(String(currentPrice + 3.2).replace(".", ",")),
    );
    await page.bringToFront();
    await root.getByRole("button", { name: "Produits", exact: true }).click();
    await root
      .getByRole("button", { name: "Ajouter un produit", exact: true })
      .click();
    const productId = `confiture-${engine}-${randomUUID().slice(0, 8)}`;
    const name = productId.replaceAll("-", " ");
    await editor.getByRole("textbox", { name: "nom", exact: true }).fill(name);
    await editor
      .getByRole("checkbox", {
        name: "Afficher dans la sélection",
        exact: true,
      })
      .check();
    await editor
      .getByRole("textbox", { name: "description", exact: true })
      .fill("Une confiture pour accompagner les fromages.");
    await editor
      .getByRole("textbox", { name: "prix (€)", exact: true })
      .fill("8,80");
    const imageResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/catalog/images") &&
        response.request().method() === "POST",
    );
    await editor
      .getByLabel("importer une photo", { exact: true })
      .setInputFiles(
        fileURLToPath(new URL("../assets/pate-de-coing.webp", import.meta.url)),
      );
    assert.equal((await imageResponse).status(), 200);
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await root.getByRole("status").waitFor();
    await client.goto(server.base + `/produit/${productId}`);
    await client.getByRole("heading", { name, exact: true }).waitFor();
    assert.ok(
      (await client.locator(".plateau-slide img").getAttribute("src")).includes(
        "/api/catalog/images/",
      ),
    );
    await client
      .getByRole("button", { name: "Ajouter au panier", exact: true })
      .click();
    await client.reload();
    await client
      .getByRole("button", { name: /panier/i })
      .first()
      .click();
    await client
      .locator(".cart-dialog")
      .getByText(name, { exact: true })
      .waitFor();
    assert.equal(
      await client.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.bringToFront();
    await editor
      .getByRole("textbox", { name: "nom", exact: true })
      .fill(name + " modifiée");
    await root.getByRole("button", { name: "Actualiser le catalogue" }).click();
    await root.getByRole("alert").waitFor();
    assert.equal(
      await editor
        .getByRole("textbox", { name: "nom", exact: true })
        .inputValue(),
      name + " modifiée",
    );
    await editor
      .getByRole("button", { name: "Annuler les modifications" })
      .click();
    await page.screenshot({
      path: `.playwright/catalog-admin-${engine}.png`,
      fullPage: true,
    });
    assert.deepEqual(errors, []);
    console.log(
      `${engine}: tarifs, reprise après réponse perdue, ruptures du panier, accompagnements, nouveau produit, photo et conservation du panier validés`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
