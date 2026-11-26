import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "./helpers/database.mjs";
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
    const navigation = page.getByRole("navigation", {
      name: "Gestion boutique",
      includeHidden: true,
    });
    await navigation.waitFor({ state: "attached" });
    const session = await (
      await page.request.get(server.base + "/api/admin/session")
    ).json();
    assert.equal(
      await page.locator(".admin-user-email").textContent(),
      session.user.email,
    );
    assert.equal(
      await page.getByRole("button", { name: /Ouvrir le panier/ }).count(),
      0,
    );
    assert.equal(await page.locator(".admin-sections").count(), 0);
    if (engine === "webkit")
      await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await navigation
      .getByRole("button", {
        name: "catalogue",
        exact: true,
        includeHidden: true,
      })
      .click();
    assert.equal(
      await navigation
        .getByRole("button", {
          name: "catalogue",
          exact: true,
          includeHidden: true,
        })
        .getAttribute("aria-pressed"),
      "true",
    );
    if (engine === "webkit")
      assert.equal(
        await page
          .getByRole("button", { name: "Ouvrir le menu" })
          .getAttribute("aria-expanded"),
        "false",
      );
    const root = page.locator(".admin-catalog");
    const editor = root.locator(".admin-catalog-editor");
    assert.equal(
      await root
        .getByText("Vos pages, vos produits, vos disponibilités.", {
          exact: true,
        })
        .count(),
      0,
    );
    const sectionHelp = root.getByRole("button", {
      name: "Aide : types de plateau",
      exact: true,
    });
    await sectionHelp.click();
    await page.getByRole("tooltip").waitFor();
    assert.match(
      await page.getByRole("tooltip").textContent(),
      /La préparation, les accompagnements proposés et le supplément/,
    );
    await root
      .getByRole("heading", { name: "types de plateau", exact: true })
      .click();
    await page.getByRole("tooltip").waitFor({ state: "detached" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: `.playwright/catalog-workspace-${engine}.png`,
      fullPage: true,
    });
    assert.equal(
      await root.getByRole("button", { name: /^hors sélection/i }).count(),
      1,
    );
    assert.equal(await root.locator(".catalog-sidebar").count(), 0);
    await root.getByRole("button", { name: /^raclettes/i }).click();
    assert.equal(
      await editor
        .getByRole("heading", { name: "Nature", exact: true })
        .count(),
      1,
    );
    assert.equal(await editor.locator("#catalog-editor-tag").count(), 0);
    const nature = editor.locator(".admin-catalog-variant").filter({
      has: page.getByRole("heading", { name: "Nature", exact: true }),
    });
    assert.equal(await nature.getAttribute("open"), null);
    await nature.locator("summary").click();
    const portion = editor.getByRole("textbox", {
      name: "poids d’une portion",
      exact: true,
    });
    const naturePrice = nature.getByRole("textbox", {
      name: "prix par portion",
      exact: true,
    });
    const initialPortion = await portion.inputValue();
    const initialNaturePrice = await naturePrice.inputValue();
    await portion.fill("300 grammes");
    assert.equal(await portion.inputValue(), "300");
    await naturePrice.fill("8,25 euros");
    assert.equal(await naturePrice.inputValue(), "8.25");
    await nature
      .getByRole("checkbox", { name: "Disponible", exact: true })
      .uncheck();
    await nature
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .uncheck();
    await editor
      .getByRole("button", {
        name: "Enregistrer les modifications",
        exact: true,
      })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();
    let seasonal = (
      await (await page.request.get(server.base + "/api/catalog")).json()
    ).products.find((product) => product.id === "raclette");
    assert.equal(seasonal.portionGrams, 300);
    assert.equal(seasonal.prices.Nature, 8.25);
    assert.ok(seasonal.unavailableOptions.includes("Nature"));
    assert.ok(seasonal.hiddenOptions.includes("Nature"));
    assert.equal(
      await nature
        .getByRole("checkbox", { name: "Afficher", exact: true })
        .isChecked(),
      false,
    );
    const seasonalClient = await context.newPage();
    await seasonalClient.goto(server.base + "/raclettes");
    await seasonalClient.locator(".raclette-varieties-list").waitFor();
    assert.equal(
      await seasonalClient
        .getByRole("heading", { name: "nature", exact: true })
        .count(),
      0,
    );
    await seasonalClient.close();
    await nature
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .check();
    await portion.fill(initialPortion);
    await naturePrice.fill(initialNaturePrice);
    await nature
      .getByRole("checkbox", { name: "Disponible", exact: true })
      .check();
    await editor
      .getByRole("button", {
        name: "Enregistrer les modifications",
        exact: true,
      })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();

    await root.getByRole("button", { name: /^fondues/i }).click();
    assert.equal(await editor.locator(".admin-catalog-price-row").count(), 6);
    const savoyarde = editor.locator(".admin-catalog-variant").filter({
      has: page.getByRole("heading", { name: "Savoyarde", exact: true }),
    });
    assert.equal(await savoyarde.getAttribute("open"), null);
    await savoyarde.locator("summary").click();
    const fonduePrice = savoyarde.getByRole("textbox", {
      name: "4 personnes · prix",
      exact: true,
    });
    const initialFonduePrice = await fonduePrice.inputValue();
    await fonduePrice.fill("36,50");
    await savoyarde
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .uncheck();
    const fonduePeople = editor.locator(".catalog-format-card").filter({
      has: page.getByRole("heading", { name: "6 personnes", exact: true }),
    });
    await fonduePeople.locator("summary").click();
    assert.equal(
      await fonduePeople
        .getByRole("textbox", { name: "poids indicatif", exact: true })
        .inputValue(),
      "1300",
    );
    await fonduePeople
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .uncheck();
    await editor
      .getByRole("button", {
        name: "Enregistrer les modifications",
        exact: true,
      })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();
    seasonal = (
      await (await page.request.get(server.base + "/api/catalog")).json()
    ).products.find((product) => product.id === "fondue");
    assert.equal(seasonal.pricesByPeople.Savoyarde[4], 36.5);
    assert.ok(seasonal.pricesByPeople.Suisse[4] !== 36.5);
    assert.deepEqual(seasonal.hiddenPeopleOptions, [6]);
    const fondueClient = await context.newPage();
    await fondueClient.goto(server.base + "/fondues");
    await fondueClient
      .getByRole("radio", { name: "Suisse", exact: true })
      .waitFor();
    assert.equal(
      await fondueClient
        .getByRole("radio", { name: "Savoyarde", exact: true })
        .count(),
      0,
    );
    assert.equal(
      await fondueClient
        .getByRole("radio", { name: "6 personnes", exact: true })
        .count(),
      0,
    );
    await fondueClient.close();
    await savoyarde
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .check();
    await fonduePeople
      .getByRole("checkbox", { name: "Afficher", exact: true })
      .check();
    await fonduePrice.fill(initialFonduePrice);
    await editor
      .getByRole("button", {
        name: "Enregistrer les modifications",
        exact: true,
      })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();

    for (const [group, path] of [
      ["raclettes", "/raclettes"],
      ["fondues", "/fondues"],
    ]) {
      await root
        .getByRole("button", { name: new RegExp(`^${group}`, "i") })
        .click();
      await editor
        .getByRole("tab", { name: "photographie", exact: true })
        .click();
      await editor
        .getByRole("button", { name: "Ajouter plateau2.webp", exact: true })
        .click();
      const addedPhoto = editor.locator(".catalog-photo-order li").last();
      await addedPhoto
        .getByRole("button", { name: "Avancer", exact: true })
        .click();
      await editor
        .getByRole("button", {
          name: "Enregistrer les modifications",
          exact: true,
        })
        .click();
      await page.locator(".cart-toast").getByRole("status").waitFor();
      const galleryClient = await context.newPage();
      await galleryClient.goto(server.base + path);
      await galleryClient
        .locator(".plateau-slide")
        .nth(1)
        .waitFor({ state: "attached" });
      assert.match(
        await galleryClient
          .locator(".plateau-slide img")
          .first()
          .getAttribute("src"),
        /plateau2/,
      );
      await galleryClient.close();
      await editor
        .locator(".catalog-photo-order li")
        .first()
        .getByRole("button", { name: "Retirer", exact: true })
        .click();
      await editor
        .getByRole("button", {
          name: "Enregistrer les modifications",
          exact: true,
        })
        .click();
      await page.locator(".cart-toast").getByRole("status").waitFor();
    }
    await root.getByRole("button", { name: /^plateaux/i }).click();
    const price = editor
      .locator(".admin-catalog-variant")
      .filter({
        has: page.getByRole("heading", { name: "4/5 personnes", exact: true }),
      })
      .getByRole("textbox", { name: "prix", exact: true });
    const formatFields = editor.locator(".admin-catalog-variant").first();
    await editor
      .getByRole("button", { name: "Ajouter un format", exact: true })
      .click();
    const newFormat = editor.locator(".admin-catalog-variant").last();
    assert.equal(await newFormat.getAttribute("open"), "");
    assert.equal(
      await newFormat
        .getByRole("textbox", {
          name: "nombre de personnes indicatif",
          exact: true,
        })
        .evaluate((input) => input === document.activeElement),
      true,
    );
    await newFormat
      .getByRole("button", { name: "Supprimer", exact: true })
      .click();
    assert.equal(await editor.locator(".admin-catalog-variant").count(), 3);
    assert.equal(await formatFields.getAttribute("open"), null);
    await formatFields.locator("summary").click();
    assert.equal(await formatFields.getAttribute("open"), "");
    const secondFormat = editor.locator(".admin-catalog-variant").nth(1);
    await secondFormat.locator("summary").click();
    assert.equal(await formatFields.getAttribute("open"), null);
    await formatFields.locator("summary").focus();
    await page.keyboard.press("Enter");
    assert.equal(await formatFields.getAttribute("open"), "");
    assert.equal(await formatFields.locator("textarea").count(), 0);
    const peopleField = formatFields.getByRole("textbox", {
      name: "nombre de personnes indicatif",
      exact: true,
    });
    await peopleField.fill("4");
    await peopleField.press("End");
    await peopleField.pressSequentially("/5");
    assert.equal(await peopleField.inputValue(), "4/5");
    const weightField = formatFields.getByRole("textbox", {
      name: "poids indicatif (g)",
      exact: true,
    });
    assert.equal(await weightField.inputValue(), "600");
    await weightField.fill("600 grammes");
    assert.equal(await weightField.inputValue(), "600");
    await price.fill("34.50 euros");
    assert.equal(await price.inputValue(), "34.50");
    await price.fill(engine === "chromium" ? "37,50" : "38,50");
    await root.getByRole("button", { name: /^raclettes/i }).click();
    await page
      .getByRole("dialog", { name: "Modifications non enregistrées" })
      .waitFor();
    await page.getByRole("button", { name: "Continuer l’édition" }).click();
    assert.equal(
      await price.inputValue(),
      engine === "chromium" ? "37.50" : "38.50",
    );
    await editor.getByRole("tab", { name: "formats & tarifs" }).focus();
    await page.keyboard.press("ArrowRight");
    assert.equal(
      await editor
        .getByRole("tab", { name: "présentation" })
        .getAttribute("aria-selected"),
      "true",
    );
    await page.keyboard.press("Home");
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
    await page.locator(".cart-toast").getByRole("status").waitFor();
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    assert.equal(await root.locator(".catalog-notice").count(), 0);
    await page
      .getByRole("button", { name: "Fermer la notification", exact: true })
      .click();
    await page.locator(".cart-toast").waitFor({ state: "detached" });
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
    await page.locator(".cart-toast").getByRole("status").waitFor();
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
    await page.locator(".cart-toast").getByRole("status").waitFor();
    await root.getByRole("button", { name: /^accompagnements/i }).click();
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
    await page.locator(".cart-toast").getByRole("status").waitFor();
    await client.bringToFront();
    await client.reload();
    await client.getByRole("radio", { name: "dînatoire", exact: true }).check();
    await client.getByRole("checkbox", { name: /Charcuterie/ }).check();
    assert.match(
      await client.locator(".plateau-price").textContent(),
      new RegExp(String(currentPrice + 3.2).replace(".", ",")),
    );
    await page.bringToFront();
    await root.getByRole("button", { name: /^épicerie/i }).click();
    await root
      .getByRole("button", { name: "Ajouter un produit", exact: true })
      .click();
    assert.equal(
      await editor
        .getByRole("tab", { name: "présentation" })
        .getAttribute("aria-selected"),
      "true",
    );
    const productId = `confiture-${engine}-${randomUUID().slice(0, 8)}`;
    const name = productId.replaceAll("-", " ");
    await editor
      .getByRole("tab", { name: "présentation", exact: true })
      .click();
    await editor.getByRole("textbox", { name: "nom", exact: true }).fill(name);
    await editor
      .locator("#catalog-editor-description")
      .fill("Une confiture pour accompagner les fromages.");
    await editor
      .getByRole("tab", { name: "formats & tarifs", exact: true })
      .click();
    await editor
      .getByRole("checkbox", {
        name: "Afficher dans la sélection",
        exact: true,
      })
      .check();
    await editor
      .getByRole("textbox", { name: "prix (€)", exact: true })
      .fill("8,80");
    await editor
      .getByRole("tab", { name: "photographie", exact: true })
      .click();
    const imageResponse = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/admin/catalog/images") &&
        response.request().method() === "POST",
    );
    await editor
      .getByLabel("Importer une photo", { exact: true })
      .setInputFiles(
        fileURLToPath(new URL("../assets/pate-de-coing.webp", import.meta.url)),
      );
    assert.equal((await imageResponse).status(), 200);
    await editor
      .getByRole("button", { name: "Enregistrer les modifications" })
      .click();
    await page.locator(".cart-toast").getByRole("status").waitFor();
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
      .getByRole("tab", { name: "présentation", exact: true })
      .click();
    await editor
      .getByRole("textbox", { name: "nom", exact: true })
      .fill(name + " modifiée");
    assert.equal(
      await editor
        .getByRole("textbox", { name: "nom", exact: true })
        .inputValue(),
      name + " modifiée",
    );
    await editor
      .getByRole("button", { name: "Annuler les modifications" })
      .click();
    if (engine === "webkit") {
      await root.getByRole("button", { name: /^plateaux/i }).click();
      const types = editor
        .locator(".catalog-config-card")
        .filter({ has: page.locator("summary", { hasText: "Dînatoire" }) });
      await types.locator("summary").click();
      await types
        .getByRole("spinbutton", { name: "supplément par plateau (€)" })
        .fill("7.35");
      await types
        .getByRole("textbox", { name: "nom", exact: true })
        .fill("Apéritif");
      const format = editor.locator(".admin-catalog-variant").filter({
        has: page.getByRole("heading", {
          name: "4/5 personnes",
          exact: true,
        }),
      });
      await format.locator("summary").click();
      await format
        .getByRole("textbox", {
          name: "nombre de personnes indicatif",
          exact: true,
        })
        .fill("4/6");
      await editor
        .getByRole("textbox", { name: "Précision prédéfinie 1", exact: true })
        .fill("Fromage préféré ");
      await editor
        .getByRole("tab", { name: "photographie", exact: true })
        .click();
      await editor
        .locator(".catalog-photo-order li")
        .last()
        .getByRole("button", { name: "Retirer" })
        .click();
      await editor
        .locator(".catalog-photo-order li")
        .nth(1)
        .getByRole("button", { name: "Avancer" })
        .click();
      await editor
        .getByRole("button", { name: "Enregistrer les modifications" })
        .click();
      await page.locator(".cart-toast").getByRole("status").waitFor();
      await client.goto(server.base + "/plateaux");
      await client
        .getByRole("radio", { name: "apéritif", exact: true })
        .check();
      await client
        .getByRole("radio", { name: "4/6 personnes", exact: true })
        .check();
      assert.match(
        await client.locator(".plateau-price").textContent(),
        new RegExp(String(currentPrice + 7.35).replace(".", ",")),
      );
      assert.equal(await client.locator(".plateau-slide").count(), 2);
      assert.match(
        await client.locator(".plateau-slide img").first().getAttribute("src"),
        /fromages1/,
      );
      await client
        .getByPlaceholder("Ajouter une précision…", { exact: true })
        .focus();
      await client
        .getByRole("button", { name: "Préciser : Fromage préféré…" })
        .click();
      assert.equal(
        await client.locator(".meal-comment textarea").inputValue(),
        "Fromage préféré ",
      );
      await page.bringToFront();
      await editor
        .getByRole("tab", { name: "formats & tarifs", exact: true })
        .click();
      const firstFormat = editor.locator(".catalog-format-card").first();
      if (!(await firstFormat.evaluate((node) => node.open)))
        await firstFormat.locator("summary").click();
      await firstFormat
        .getByRole("checkbox", { name: "Afficher", exact: true })
        .uncheck();
      await editor
        .getByRole("button", { name: "Enregistrer les modifications" })
        .click();
      await page.locator(".cart-toast").getByRole("status").waitFor();
      assert.equal(
        await firstFormat
          .getByRole("checkbox", { name: "Afficher", exact: true })
          .isChecked(),
        false,
      );
      const savedCatalog = await (
        await page.request.get(server.base + "/api/catalog")
      ).json();
      assert.ok(
        savedCatalog.products
          .find((product) => product.id === "plateau")
          .hiddenOptions.includes("4/5 personnes"),
      );
      await client.bringToFront();
      let refreshCatalog = client.waitForResponse((response) =>
        response.url().endsWith("/api/catalog"),
      );
      await client.evaluate(() => window.dispatchEvent(new Event("focus")));
      await refreshCatalog;
      await client
        .getByRole("radio", { name: "4/6 personnes", exact: true })
        .waitFor({ state: "detached" });
      assert.equal(
        await client
          .getByRole("radio", { name: "6/8 personnes", exact: true })
          .isChecked(),
        true,
      );
      assert.equal(
        await client.locator(".meal-comment textarea").inputValue(),
        "Fromage préféré ",
      );
      await page.bringToFront();
      await firstFormat
        .getByRole("checkbox", { name: "Afficher", exact: true })
        .check();
      const editedType = editor
        .locator(".catalog-type-settings > details")
        .nth(1);
      if (!(await editedType.evaluate((node) => node.open)))
        await editedType.locator("summary").click();
      await editedType
        .getByRole("checkbox", { name: "Afficher", exact: true })
        .uncheck();
      await editor
        .getByRole("button", { name: "Enregistrer les modifications" })
        .click();
      await page.locator(".cart-toast").getByRole("status").waitFor();
      await client.bringToFront();
      refreshCatalog = client.waitForResponse((response) =>
        response.url().endsWith("/api/catalog"),
      );
      await client.evaluate(() => window.dispatchEvent(new Event("focus")));
      await refreshCatalog;
      await client
        .getByRole("radio", { name: "apéritif", exact: true })
        .waitFor({ state: "detached" });
      assert.equal(
        await client
          .getByRole("radio", { name: "fin de repas", exact: true })
          .isChecked(),
        true,
      );
      assert.equal(
        await client
          .getByRole("radio", { name: "4/6 personnes", exact: true })
          .count(),
        1,
      );
      assert.equal(
        await client
          .getByRole("radio", { name: "6/8 personnes", exact: true })
          .isChecked(),
        true,
      );
      assert.equal(
        await client
          .getByRole("button", { name: "Ajouter au panier", exact: true })
          .isEnabled(),
        true,
      );
      await page.bringToFront();
    }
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
