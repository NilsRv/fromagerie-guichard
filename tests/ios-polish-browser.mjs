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
        const hero = await page.evaluate(() => {
          const scene = document.querySelector(".hero-scene");
          const photo = document.querySelector(".hero-backdrop");
          const actions = document.querySelector(".hero-scene-links");
          return {
            nativeScroll: CSS.supports("animation-timeline", "scroll(root)"),
            transform: getComputedStyle(scene).transform,
            position: getComputedStyle(scene).position,
            top: scene.getBoundingClientRect().top,
            bottom: scene.getBoundingClientRect().bottom,
            photoBottom: photo.getBoundingClientRect().bottom,
            actionsBottom: actions.getBoundingClientRect().bottom,
            promoted: getComputedStyle(photo).willChange,
          };
        });
        assert.equal(
          hero.position,
          hero.nativeScroll ? "relative" : "sticky",
          "Use native scroll timelines, with sticky fallback for older browsers",
        );
        assert.equal(
          hero.transform,
          "none",
          "No viewport-sized transformed layer that Safari can clip",
        );
        assert.ok(
          hero.bottom >= height - 1,
          "Photo section fills the viewport",
        );
        assert.ok(
          hero.photoBottom >= hero.bottom - 1,
          "Photo extends to the bottom of its section",
        );
        assert.equal(
          hero.promoted,
          "auto",
          "No permanent parallax layer on touch devices",
        );
        if (height >= 640)
          assert.ok(
            hero.actionsBottom <= height + 1,
            "Hero actions stay above browser controls",
          );
        for (const offset of [100, 260, 40, 360, 0]) {
          const state = await page.evaluate(async (offset) => {
            window.scrollTo({ top: offset, behavior: "instant" });
            await new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            );
            const scene = document.querySelector(".hero-scene");
            const photo = document.querySelector(".hero-backdrop");
            return {
              top: scene.getBoundingClientRect().top,
              drift: new DOMMatrixReadOnly(getComputedStyle(photo).transform)
                .m42,
              jsPin: scene.style.getPropertyValue("--hero-pin"),
              scroll: scrollY,
            };
          }, offset);
          assert.ok(
            Math.abs(state.top - hero.top) < 2,
            `Hero stays anchored after a rapid scroll to ${offset}px`,
          );
          assert.equal(
            state.jsPin,
            "",
            "No JavaScript translation of the whole hero",
          );
          if (offset > 0 && hero.nativeScroll)
            assert.ok(
              state.drift < 0,
              "Browser-driven photo parallax stays active",
            );
          if (offset === 100)
            assert.ok(
              (await page.locator(".selection").boundingBox()).y >= height - 1,
              "The next cream section stays below the screen during the initial hero scroll",
            );
        }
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
        assert.equal(
          await page
            .locator(".hero-scene")
            .evaluate((element) => getComputedStyle(element).backgroundColor),
          "rgba(0, 0, 0, 0)",
          "Hero does not supply a dark green tint to Safari chrome",
        );
        const checkNavigationAlignment = async () => {
          const { headerTop, basketTop, position } = await page.evaluate(() => {
            const header = document.querySelector(".header");
            const basket = document.querySelector(".floating-cart");
            return {
              headerTop: header.getBoundingClientRect().top,
              basketTop: basket.getBoundingClientRect().top,
              position: getComputedStyle(basket).position,
            };
          });
          assert.ok(
            Math.abs(headerTop - basketTop) < 1,
            "Basket follows the navbar during scroll and viewport changes",
          );
          assert.equal(position, "sticky");
        };
        await checkNavigationAlignment();
        await page.evaluate(() => scrollTo({ top: 450, behavior: "instant" }));
        await page.waitForTimeout(100);
        await checkNavigationAlignment();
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
        await checkNavigationAlignment();
        await page.setViewportSize({ width, height: height + 80 });
        await checkNavigationAlignment();
        await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
        await checkNavigationAlignment();
        await page.setViewportSize({ width, height });
        await page.evaluate(() =>
          document.documentElement.style.setProperty("--nav-top", "24px"),
        );
        await checkNavigationAlignment();
        await page.evaluate(() =>
          document.documentElement.style.removeProperty("--nav-top"),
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
