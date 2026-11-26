import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

let server;
const pages = [
  "/",
  "/plateaux",
  "/raclettes",
  "/fondues",
  "/autres-produits",
  "/produit/coing",
  "/produit/comte",
  "/votre-choix",
  "/la-maison",
  "/a-propos",
  "/contact",
  "/informations",
  "/gestion",
  "/page-inconnue",
];
await mkdir(".playwright/responsive", { recursive: true });
let browser;
async function fits(page, label) {
  const size = await page.evaluate(() => ({
    width: innerWidth,
    content: document.documentElement.scrollWidth,
  }));
  assert.ok(
    size.content <= size.width + 1,
    `${label}: débordement ${size.content}/${size.width}`,
  );
}
async function ready(page) {
  await page.locator("main :is(h1,h2)").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
}
async function photograph(page, name) {
  await page.evaluate(async () => {
    for (const image of document.querySelectorAll('main img[loading="lazy"]'))
      image.loading = "eager";
    await Promise.all(
      [...document.images].map((image) => image.decode().catch(() => {})),
    );
  });
  await page.screenshot({
    path: `.playwright/responsive/${name}.png`,
    fullPage: !(await page.locator(".cart-dialog[open]").count()),
  });
}
try {
  for (const engine of ["chromium", "webkit"]) {
    // Each engine has its own order store and rate limit budget.
    server = await startTestServer();
    browser = await launchBrowser(engine);
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [768, 1024],
      [844, 390],
      [667, 375],
    ]) {
      const context = await browser.newContext({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
        reducedMotion: width === 667 ? "no-preference" : "reduce",
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      for (const path of pages) {
        await page.goto(server.base + path);
        await ready(page);
        await fits(page, `${engine} ${width} ${path}`);
        if (path === "/") {
          const scene = await page.locator(".hero-scene").boundingBox();
          const actions = await page.locator(".hero-scene-links").boundingBox();
          assert.ok(
            actions.y + actions.height <= scene.y + scene.height + 1,
            "Both hero actions remain inside the image, including landscape",
          );
        }
        if (path === "/" && width <= 600) {
          assert.equal(
            await page
              .locator(".boutique-address")
              .evaluate((e) => getComputedStyle(e).display),
            "grid",
          );
          const storefront = await page
            .locator(".boutique-photo img")
            .boundingBox();
          assert.ok(
            storefront.height < storefront.width,
            "Mobile: storefront keeps a landscape crop",
          );
          const photo = await page
            .locator(".selection-photo")
            .first()
            .boundingBox();
          const copy = await page
            .locator(".selection-copy")
            .first()
            .boundingBox();
          assert.ok(
            copy.y >= photo.y + photo.height,
            "Mobile: copy follows the full-width photo",
          );
          assert.ok(
            Math.abs(copy.x - photo.x) < 1,
            "Mobile: photo and text share the same gutter",
          );
        }

        if (engine === "chromium" && [320, 390, 768].includes(width))
          await photograph(
            page,
            `${path === "/" ? "home" : path.slice(1).replaceAll("/", "-")}-${width}`,
          );
      }
      await page.goto(server.base + "/plateaux");
      await ready(page);
      if (width <= 750) {
        const dots = page.locator(".plateau-gallery-dots button");
        await dots.last().tap();
        assert.equal(await dots.last().getAttribute("aria-pressed"), "true");
      }
      await page
        .getByRole("button", { name: "Ouvrir le menu", exact: true })
        .tap();
      assert.equal(
        await page.evaluate(() => document.documentElement.style.overflowY),
        "hidden",
      );
      await page
        .getByRole("navigation", { name: "Navigation principale" })
        .getByRole("link", { name: "Raclettes", exact: true })
        .tap();
      await page.waitForURL(server.base + "/raclettes");
      assert.notEqual(
        await page.evaluate(() => document.documentElement.style.overflowY),
        "hidden",
      );
      const addRaclette = page.locator(".raclette-counter button").nth(1);
      await addRaclette.tap();
      await page
        .getByRole("button", { name: "Ajouter au panier", exact: true })
        .tap();
      await page.locator(".cart-toast").waitFor();
      await page.goto(server.base + "/plateaux");
      await page
        .locator(".meal-comment textarea")
        .fill(
          "Sans bleu, avec un chèvre bien affiné et quelques pâtes pressées.",
        );
      await page
        .getByRole("button", { name: "Ajouter au panier", exact: true })
        .tap();
      await page.locator(".cart-toast").waitFor();
      await page.locator(".cart-button").tap();
      await page.locator(".cart-dialog").waitFor();
      await fits(page, `${engine} ${width} panier`);
      const footer = await page.locator(".cart-bottom").boundingBox();
      assert.ok(
        footer.y + footer.height <= height + 1,
        "Action de retrait visible sans défiler",
      );
      assert.ok(
        (
          await page
            .locator(".cart-line .quantity button")
            .first()
            .boundingBox()
        ).height >= 44,
      );
      if (engine === "chromium") await photograph(page, `panier-${width}`);
      await page.locator(".cart-note-link.has-note").tap();
      await page.locator(".cart-note-editor").waitFor();
      const popover = await page.locator(".cart-note-editor").boundingBox();
      assert.ok(
        popover.x >= 0 && popover.x + popover.width <= width + 1,
        "Précisions contenues dans l’écran",
      );
      await page.getByRole("button", { name: "Annuler", exact: true }).tap();
      await page
        .getByRole("button", { name: "Préparer mon retrait", exact: true })
        .tap();
      await page.waitForURL(server.base + "/commande");
      await page.locator("#customer-name").waitFor();
      await page
        .locator(".pickup-days-row button:not(:disabled)")
        .first()
        .waitFor();
      await fits(page, `${engine} ${width} commande`);
      const small = await page
        .locator(
          ".checkout input:not([type=checkbox]):not([type=radio]), .checkout textarea",
        )
        .evaluateAll((elements) =>
          elements
            .filter(
              (element) => parseFloat(getComputedStyle(element).fontSize) < 16,
            )
            .map((element) => element.id),
        );
      assert.deepEqual(
        small,
        [],
        "Les champs ne doivent pas provoquer le zoom iOS",
      );
      await page.locator("#customer-name").fill("Camille Martin");
      await page.locator("#customer-name").press("Enter");
      assert.equal(
        await page
          .locator("#customer-email")
          .evaluate((element) => element === document.activeElement),
        true,
      );
      await page.locator("#customer-email").fill("camille@example.test");
      await page.locator("#customer-phone").fill("0612345678");
      await page
        .getByRole("button", { name: /Voir l’article|Voir les \d+ articles/ })
        .tap();
      await page.locator(".order-summary-lines").waitFor({ state: "visible" });
      if (engine === "chromium") await photograph(page, `commande-${width}`);
      for (const [selector, value] of [
        ["#card-number", "4242424242424242"],
        ["#card-expiry", "1230"],
        ["#card-cvc", "123"],
        ["#billing-address", "18 rue de Test"],
        ["#billing-postal-code", "94230"],
        ["#billing-city", "Cachan"],
      ])
        await page.locator(selector).fill(value);
      await page.locator("#customer-consent").check();
      await page
        .getByRole("button", {
          name: "Confirmer et payer ma commande",
          exact: true,
        })
        .tap();
      await page.locator(".receipt").waitFor();
      await fits(page, `${engine} ${width} confirmation`);
      if (engine === "chromium")
        await photograph(page, `confirmation-${width}`);
      assert.deepEqual(errors, [], `${engine} ${width}: erreurs JavaScript`);
      await context.close();
      console.log(
        `${engine} ${width}px : pages, menu, panier et commande validés`,
      );
    }
    await browser.close();
    browser = undefined;
    await server.close();
    server = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
}
