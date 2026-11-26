import { launchBrowser } from "./helpers/browser.mjs";
import { startTestServer } from "./helpers/server.mjs";
import { readFile, mkdir } from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
const server = await startTestServer();
const { base, dir } = server;
let browser;
try {
  browser = await launchBrowser();
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await mkdir(".playwright", { recursive: true });
  await page.goto(base);
  await page.locator("h1").waitFor();
  for (
    let y = 0;
    y < (await page.evaluate(() => document.body.scrollHeight));
    y += 650
  ) {
    await page.evaluate((y) => window.scrollTo(0, y), y);
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({
    path: ".playwright/home-desktop.png",
    fullPage: true,
  });
  assert.match(await page.locator("h1").innerText(), /du fromage pour/);
  assert.equal(
    await page.locator(".hero-occasion").innerText(),
    "une raclette",
  );
  const headerBasket = await page.locator(".cart-button").boundingBox();
  assert.equal(await page.locator(".cart-button").count(), 1);
  assert.equal(await page.locator(".floating-cart.on-footer").count(), 0);
  await page.locator(".footer-bottom").scrollIntoViewIfNeeded();
  assert.ok(
    await page
      .locator(".footer")
      .evaluate((el) => el.getBoundingClientRect().top <= 0),
    "Footer must cover the top of the viewport at the end of the page",
  );
  assert.deepEqual(
    await page.locator(".header").evaluate((el) => {
      const style = getComputedStyle(el);
      return [
        style.borderTopWidth,
        style.borderRightWidth,
        style.borderBottomWidth,
        style.borderLeftWidth,
      ];
    }),
    ["0px", "0px", "1px", "0px"],
  );
  await page.locator(".floating-cart.on-footer").waitFor();
  const footerBasket = await page.locator(".cart-button").boundingBox();
  assert.ok(Math.abs(headerBasket.x - footerBasket.x) < 2);
  assert.ok(Math.abs(headerBasket.y - footerBasket.y) < 2);
  assert.equal(
    await page
      .locator(".cart-button")
      .evaluate((el) => getComputedStyle(el).color),
    "rgb(243, 242, 233)",
  );
  await page.locator(".cart-button").click();
  await page.locator(".cart-dialog").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".cart-dialog").waitFor({ state: "detached" });
  for (const route of [
    "/plateaux",
    "/raclettes",
    "/fondues",
    "/autres-produits",
    "/a-propos",
    "/contact",
    "/informations",
  ]) {
    await page.goto(base + route);
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await page.locator('[aria-label="Fil d’Ariane"]').count(), 0);
    if (["/plateaux", "/raclettes", "/fondues"].includes(route)) {
      await page.evaluate(() => document.fonts.ready);
      const gallery = page.locator(".plateau-gallery");
      const initialTop = await gallery.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      await page.evaluate(() => scrollTo({ top: 24, behavior: "instant" }));
      const scrolledTop = await gallery.evaluate(
        (el) => el.getBoundingClientRect().top,
      );
      assert.ok(
        Math.abs(scrolledTop - initialTop) < 0.5,
        `Initial gallery jump on ${route}`,
      );
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
    }
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
      `Overflow on ${route}`,
    );
  }
  await page.goto(base + "/fondues");
  assert.equal(
    await page
      .getByRole("group", { name: "votre fondue", exact: true })
      .count(),
    1,
  );
  await page
    .getByRole("button", { name: "Découvrir la composition des fondues" })
    .hover();
  await page.getByRole("tooltip").waitFor();
  assert.match(
    await page.getByRole("tooltip").innerText(),
    /Abondance, Beaufort, Comté fruité/,
  );
  assert.match(
    await page.getByRole("tooltip").innerText(),
    /Gruyère Suisse, Vacherin Fribourgeois/,
  );
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: "Voir les poids des fondues" })
    .hover();
  await page.getByRole("tooltip").waitFor();
  const fondueWeights = await page.getByRole("tooltip").innerText();
  for (const weight of ["900 g", "1,3 kg", "2,2 kg"])
    assert.ok(fondueWeights.includes(weight));
  await page.keyboard.press("Escape");
  for (const [type, prices] of [
    ["Savoyarde", [35, 49, 82]],
    ["Suisse", [38, 54, 90]],
  ]) {
    await page.getByRole("radio", { name: type, exact: true }).check();
    for (const [index, count] of [4, 6, 10].entries()) {
      await page
        .getByRole("radio", { name: `${count} personnes`, exact: true })
        .check();
      assert.equal(
        (await page.locator(".plateau-price").innerText()).replace(/\s/g, ""),
        `${prices[index]}€`,
      );
    }
  }
  await page.goto(base + "/autres-produits");
  await page.getByRole("button", { name: "douceurs", exact: true }).click();
  assert.equal(await page.locator(".product-card").count(), 1);
  await page.getByRole("button", { name: "tous", exact: true }).click();
  assert.equal(await page.locator(".product-card").count(), 3);
  await page.goto(base + "/plateaux");
  await page.getByRole("radio", { name: "6/8 personnes", exact: true }).check();
  await page.getByRole("radio", { name: /dînatoire/i }).check();
  await page.getByRole("checkbox", { name: /Charcuterie/ }).check();
  const notes = page.locator(".meal-comment textarea");
  assert.equal(
    await page.locator(".meal-comment").getAttribute("data-expanded"),
    null,
  );
  await notes.focus();
  await page
    .getByRole("button", { name: "Préciser : envie de…", exact: true })
    .click();
  await page.keyboard.insertText("chèvre");
  await page
    .getByRole("button", { name: "Préciser : sans…", exact: true })
    .click();
  await page.keyboard.insertText("bleu");
  assert.equal(await notes.inputValue(), "Envie de chèvre\nSans bleu");
  await page
    .getByRole("button", { name: "Préciser : sans…", exact: true })
    .click();
  assert.equal(await notes.inputValue(), "Envie de chèvre\nSans bleu");
  assert.equal(
    await notes.evaluate(
      (el) =>
        el === document.activeElement && el.selectionStart === el.value.length,
    ),
    true,
  );
  await page
    .locator(".meal-comment textarea")
    .fill("Sans bleu. Allergie aux noix.");
  await page.getByRole("button", { name: "Ajouter au panier" }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Ouvrir le panier, 1 article", exact: true })
    .click();
  assert.match(await page.locator(".cart-line").innerText(), /6\/8 personnes/);
  await page.locator(".cart-line").first().hover();
  await page
    .getByRole("button", {
      name: "Modifier les précisions pour Le plateau de fromages",
    })
    .click();
  assert.match(
    await page.locator(".cart-note-editor textarea").inputValue(),
    /Allergie aux noix/,
  );
  await page
    .getByRole("button", { name: "Enregistrer mes précisions" })
    .click();
  await page
    .getByRole("button", { name: "Augmenter Le plateau de fromages" })
    .click();
  assert.equal(await page.locator(".quantity>span").innerText(), "2");
  assert.match(await page.locator(".cart-total").innerText(), /120/);
  await page
    .getByRole("button", { name: "Préparer mon retrait", exact: true })
    .click();
  await page.waitForURL(base + "/commande");
  assert.equal(await page.locator(".cart-dialog").count(), 0);
  await page.locator("#customer-name").fill("TEST — client navigateur");
  await page.locator("#customer-phone").fill("0612345678");
  await page.locator("#customer-email").fill("client@example.test");
  const date = new Date();
  date.setDate(date.getDate() + 4);
  while (date.getDay() === 1) date.setDate(date.getDate() + 1);
  const dateString = date.toISOString().slice(0, 10);
  const calendar = page.locator("#pickup-date");
  for (
    let i = 0;
    i < 4 && !(await calendar.locator(`[data-date="${dateString}"]`).count());
    i++
  )
    await calendar.getByRole("button", { name: "Semaine suivante" }).click();
  await calendar.locator(`[data-date="${dateString}"]`).click();
  await page.locator("#billing-address").fill("18 rue de Test");
  await page.locator("#billing-postal-code").fill("94230");
  await page.locator("#billing-city").fill("Cachan");
  await page.locator("#card-number").fill("4242424242424242");
  assert.equal(
    await page.locator("#card-number").inputValue(),
    "4242 4242 4242 4242",
  );
  await page.locator("#card-expiry").fill("1230");
  assert.equal(await page.locator("#card-expiry").inputValue(), "12 / 30");
  await page.locator("#card-cvc").fill("123");
  await page.locator(".consent input").check();
  let submitted;
  page.on("request", (req) => {
    if (req.url().endsWith("/api/orders") && req.method() === "POST")
      submitted = req.postDataJSON();
  });
  await page
    .getByRole("button", {
      name: "Confirmer et payer ma commande",
      exact: true,
    })
    .click();
  await page.locator(".receipt").waitFor();
  assert.match(await page.locator(".receipt").innerText(), /enregistrée/);
  const ref = await page.locator(".receipt>.eyebrow").innerText();
  assert.deepEqual(submitted.payment, { method: "card", mode: "simulation" });
  assert.equal(submitted.billingAddress.postalCode, "94230");
  assert.equal(JSON.stringify(submitted).includes("4242"), false);
  assert.match(await page.locator(".receipt").innerText(), /aucun débit/);
  const repeat = await page.request.post(base + "/api/orders", {
    data: submitted,
  });
  assert.equal((await repeat.json()).reference, ref);
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Télécharger mon récapitulatif" })
    .click();
  const download = await downloadPromise;
  assert.match(download.suggestedFilename(), /guichard-G-/);
  const downloadedText = await readFile(await download.path(), "utf8");
  assert.match(downloadedText, /Dînatoire/);
  assert.match(downloadedText, /client@example.test/);
  assert.match(downloadedText, /Paiement simulé/);
  assert.match(downloadedText, /Charcuterie/);
  assert.match(downloadedText, /Allergie aux noix/);
  await page.getByRole("button", { name: "Continuer la visite" }).click();
  assert.equal(await page.locator(".cart-count").innerText(), "(0)");
  assert.equal(
    (await page.request.get(base + "/api/admin/orders")).status(),
    401,
  );
  await page.goto(base + "/gestion");
  await page
    .locator("#admin-key")
    .fill((await readFile(path.join(dir, "admin-token"), "utf8")).trim());
  await page.getByRole("button", { name: "Ouvrir les demandes" }).click();
  await page.locator(".admin-order").waitFor();
  assert.equal(await page.locator(".admin-order").count(), 1);
  await page.locator(".admin-order-expand").click();
  assert.match(
    await page.locator(".admin-order").innerText(),
    /Allergie aux noix/,
  );
  assert.match(await page.locator(".admin-order").innerText(), /Dînatoire/);
  assert.match(
    await page.locator(".admin-order").innerText(),
    /client@example.test/,
  );
  await page.locator(".admin-order select").selectOption("Confirmée");
  await page.waitForTimeout(200);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  assert.equal(
    await page.locator(".admin-order select").inputValue(),
    "Confirmée",
  );
  for (const width of [390, 320, 768]) {
    await page.setViewportSize({ width, height: 844 });
    for (const route of [
      "/",
      "/plateaux",
      "/raclettes",
      "/fondues",
      "/autres-produits",
      "/a-propos",
      "/contact",
    ]) {
      await page.goto(base + route);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth,
        ),
        false,
        `Overflow ${width} ${route}`,
      );
    }
    if (width === 390) {
      await page.goto(base);
      await page
        .getByRole("button", { name: "Ouvrir le menu", exact: true })
        .click();
      await page
        .locator(".nav")
        .getByRole("link", { name: /^plateaux$/i })
        .click();
      await page.locator(".nav.open").waitFor({ state: "detached" });
      assert.equal(await page.locator(".nav.open").count(), 0);
      await page
        .getByRole("radio", { name: "4/5 personnes", exact: true })
        .check();
      await page.screenshot({ path: ".playwright/product-mobile.png" });
      assert.equal(new URL(page.url()).pathname, "/plateaux");
      await page.goto(base);
      for (
        let y = 0;
        y < (await page.evaluate(() => document.body.scrollHeight));
        y += 600
      ) {
        await page.evaluate((y) => window.scrollTo(0, y), y);
        await page.waitForTimeout(90);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: ".playwright/home-mobile.png",
        fullPage: true,
      });
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS: 8 routes, desktop/mobile/tablet, filters, cart persistence, quantities, checkout, download, server persistence, idempotency, admin auth and status, mobile menu, Escape, zero overflow or browser errors.",
  );
} finally {
  await browser?.close();
  await server.close();
}
