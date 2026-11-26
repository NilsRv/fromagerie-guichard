import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const [width, height] of [
        [320, 568],
        [390, 844],
        [390, 664],
        [430, 932],
        [667, 375],
      ]) {
        const page = await browser.newPage({
          viewport: { width, height },
          hasTouch: true,
          isMobile: true,
          deviceScaleFactor: 2,
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.addInitScript(() =>
          localStorage.setItem(
            "guichard-cart",
            JSON.stringify(
              Array.from({ length: 8 }, (_, i) => ({
                id: "plateau",
                option: "4/5 personnes",
                quantity: 2,
                customization: {
                  occasion: "fin-de-repas",
                  extras: [],
                  comment: `Précision ${i}`,
                },
              })),
            ),
          ),
        );
        await page.goto(server.base);
        await page.locator("h1").waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.match(
          await page.locator('meta[name="viewport"]').getAttribute("content"),
          /viewport-fit=cover/,
        );
        assert.equal(await page.locator('meta[name="theme-color"]').count(), 0);
        const sticky = await page
          .locator(".selection-panel")
          .first()
          .evaluate((e) => getComputedStyle(e).position);
        const stacks = height >= 720 || (width <= 480 && height >= 640);
        assert.equal(sticky, stacks ? "sticky" : "relative");
        if (stacks) {
          await page
            .locator(".selection-panel")
            .first()
            .evaluate((e) =>
              scrollTo({
                top: e.getBoundingClientRect().top + scrollY - 68,
                behavior: "instant",
              }),
            );
          const action = await page
            .locator(".selection-panel .dotted-cta")
            .first()
            .boundingBox();
          assert.ok(
            action.y + action.height <= height + 1,
            "Sticky product keeps its CTA visible",
          );
        }
        await page.evaluate(() => scrollTo({ top: 450, behavior: "instant" }));
        await page.waitForTimeout(100);
        const position = await page.evaluate(() => scrollY);
        const basket = await page.locator(".cart-button").boundingBox();
        await page.touchscreen.tap(
          basket.x + basket.width / 2,
          basket.y + basket.height / 2,
        );
        await page.locator(".cart-dialog[open]").waitFor();
        await page.waitForTimeout(300);
        assert.equal(
          await page.evaluate(() => document.documentElement.style.overflowY),
          "hidden",
        );
        assert.ok(
          Math.abs((await page.evaluate(() => scrollY)) - position) < 1,
          "Opening the drawer keeps the background position",
        );
        const gestures = await page.evaluate(() => {
          const fire = (node, type, y) => {
            const event = new Event(type, { bubbles: true, cancelable: true });
            Object.defineProperty(event, "touches", {
              value: [{ clientX: 20, clientY: y }],
            });
            node.dispatchEvent(event);
            return event.defaultPrevented;
          };
          fire(document.body, "touchstart", 100);
          const outside = fire(document.body, "touchmove", 50);
          const line = document.querySelector(".cart-line");
          fire(line, "touchstart", 100);
          const inside = fire(line, "touchmove", 50);
          return { outside, inside };
        });
        assert.deepEqual(
          gestures,
          { outside: true, inside: false },
          "Background gestures blocked; product list remains scrollable",
        );
        const image = page.locator(".cart-line > img").first();
        const imageBox = await image.boundingBox();
        assert.ok(Math.abs(imageBox.width / imageBox.height - 0.75) < 0.01);
        assert.equal(
          await image.evaluate((e) => getComputedStyle(e).objectFit),
          "contain",
        );
        const plus = page
          .locator(".cart-line .quantity")
          .first()
          .locator("button")
          .last();
        await plus.tap();
        await page.waitForTimeout(250);
        assert.equal(
          await plus.evaluate((e) => getComputedStyle(e).backgroundColor),
          "rgba(0, 0, 0, 0)",
          "Tap does not leave a hover fill",
        );
        if (engine === "chromium")
          await page.screenshot({ path: `.playwright/ios-cart-${width}.png` });
        await page
          .getByRole("button", { name: "Fermer le panier", exact: true })
          .tap();
        await page.locator(".cart-dialog").waitFor({ state: "detached" });
        assert.notEqual(
          await page.evaluate(() => document.documentElement.style.overflowY),
          "hidden",
        );
        assert.ok(
          Math.abs((await page.evaluate(() => scrollY)) - position) < 1,
          "Closing preserves the page position",
        );
        assert.ok(
          (await page.locator(".footer").boundingBox()).height >= height,
          "Footer fills the viewport",
        );
        if (engine === "chromium" && width === 390 && height === 844) {
          await page
            .locator(".footer")
            .screenshot({ path: ".playwright/ios-footer-390.png" });
        }
        await page.goto(server.base + "/commande");
        await page.locator("#customer-name").waitFor();
        assert.equal(
          await page.locator(".checkout-cart .cart-word").isVisible(),
          false,
        );
        assert.equal(
          await page.locator(".checkout-cart .cart-button > svg").isVisible(),
          true,
        );
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth > innerWidth,
          ),
          false,
        );
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `${engine} ${width}: drawer lock, gestures, images, touch states, sticky cards, footer and checkout basket verified`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
