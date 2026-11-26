import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "./helpers/database.mjs";
import { createDatabase } from "../server/db/client.ts";
import { provisionShopUser } from "../server/auth/provision.ts";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
import { totp } from "./helpers/auth.mjs";

assert.ok(
  process.env.TEST_DATABASE_URL,
  "TEST_DATABASE_URL doit désigner une base jetable.",
);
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
    const email = `${randomUUID()}@example.test`,
      password = randomUUID() + "Safe!";
    await provisionShopUser(connection.db, {
      email,
      password,
      name: "Boutique test",
    });
    browser = await launchBrowser(engine);
    const page = await browser.newPage({
      viewport: { width: engine === "chromium" ? 1440 : 390, height: 900 },
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(server.base + "/gestion");
    await page.locator("#shop-email").fill(email);
    await page.locator("#shop-password").fill(password);
    await page.screenshot({ path: `.playwright/auth-${engine}.png` });
    await page
      .getByRole("button", { name: "Se connecter", exact: true })
      .click();
    await page.locator("#setup-password").fill(password);
    await page
      .getByRole("button", { name: "Configurer mon application" })
      .click();
    await page.locator(".admin-auth-qr").waitFor();
    assert.ok(
      (await page.locator(".admin-auth-qr").getAttribute("src")).startsWith(
        "data:image/png",
      ),
    );
    const secret = await page.locator(".admin-auth-secret").textContent();
    const uri = `otpauth://totp/Test?secret=${secret}`;
    await page.locator("#shop-code").fill(await totp(uri));
    await page
      .getByRole("button", { name: "Vérifier le code", exact: true })
      .click();
    await page.locator(".admin-backup-codes").waitFor();
    assert.equal(await page.locator(".admin-backup-codes li").count(), 10);
    await page.getByLabel("J’ai conservé mes codes de secours").check();
    let firstLoad = true;
    await page.route("**/api/admin/orders", (route) => {
      if (firstLoad) {
        firstLoad = false;
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            message: "Indisponibilité temporaire de test",
          }),
        });
      }
      return route.continue();
    });
    await page.getByRole("button", { name: "Ouvrir la boutique" }).click();
    await page.getByRole("heading", { name: "votre accès boutique" }).waitFor();
    await page
      .getByRole("button", { name: "Ouvrir la boutique", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "commandes", exact: true })
      .waitFor();
    await page.reload();
    await page
      .getByRole("heading", { name: "commandes", exact: true })
      .waitFor();
    const account = page.getByRole("button", { name: email, exact: true });
    assert.equal(
      await page
        .getByRole("button", { name: "Déconnexion", exact: true })
        .count(),
      0,
    );
    await account.click();
    await page.keyboard.press("Escape");
    assert.equal(await account.getAttribute("aria-expanded"), "false");
    await account.click();
    await page
      .getByRole("button", { name: "Déconnexion", exact: true })
      .click();
    await page.locator("#shop-email").fill(email);
    await page.locator("#shop-password").fill(password);
    await page
      .getByRole("button", { name: "Se connecter", exact: true })
      .click();
    await page.locator("#shop-code").fill(await totp(uri));
    await page
      .getByRole("button", { name: "Vérifier le code", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "commandes", exact: true })
      .waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.deepEqual(errors, []);
    await account.click();
    await page
      .getByRole("button", { name: "Déconnexion", exact: true })
      .click();
    assert.equal(
      (await page.request.get(server.base + "/api/admin/orders")).status(),
      401,
    );
    console.log(
      `PASS ${engine}: connexion, QR local, TOTP, codes de secours, session après rechargement, reconnexion et déconnexion.`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
