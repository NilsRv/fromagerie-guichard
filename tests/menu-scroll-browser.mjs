import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const [width, height] of [
        [390, 844],
        [667, 375],
        [768, 1024],
      ]) {
        const page = await browser.newPage({
          viewport: { width, height },
          hasTouch: true,
          isMobile: true,
          reducedMotion: width === 768 ? "reduce" : "no-preference",
        });
        const tapToggle = async () => {
          const rect = await page.locator(".menu-toggle").boundingBox();
          assert.ok(
            rect && rect.y >= 0,
            "Menu button is reachable in the viewport",
          );
          await page.touchscreen.tap(
            rect.x + rect.width / 2,
            rect.y + rect.height / 2,
          );
        };
        for (const route of ["/", "/plateaux", "/la-maison"]) {
          await page.goto(server.base + route);
          await page.locator("h1").waitFor();
          await page.evaluate(() =>
            window.scrollTo({ top: 450, behavior: "instant" }),
          );
          await page.waitForTimeout(150);
          const position = await page.evaluate(() => window.scrollY);
          const before = await page.locator(".header").boundingBox();
          await tapToggle();
          await page.waitForTimeout(150);
          const after = await page.locator(".header").boundingBox();
          assert.ok(
            Math.abs(after.y - before.y) < 1,
            `${engine} ${width} ${route}: navbar shifted ${before.y} → ${after.y}`,
          );
          assert.ok(
            Math.abs((await page.evaluate(() => window.scrollY)) - position) <
              1,
            `${engine} ${width} ${route}: opening scroll ${position} → ${await page.evaluate(() => window.scrollY)}`,
          );
          const nav = page.getByRole("navigation", {
            name: "Navigation principale",
          });
          assert.ok(await nav.isVisible());
          const box = await nav.boundingBox();
          assert.ok(
            box.y >= 0 && box.y + box.height <= height + 1,
            "Menu stays in the viewport",
          );
          if (engine !== "webkit") {
            await page.mouse.move(width - 4, height - 4);
            await page.mouse.wheel(0, 240);
          }
          await page.waitForTimeout(200);
          assert.ok(
            Math.abs((await page.evaluate(() => window.scrollY)) - position) <
              1,
            "Background stays locked while the menu is open",
          );
          await tapToggle();
          assert.ok(
            Math.abs((await page.evaluate(() => window.scrollY)) - position) <
              1,
            "Closing preserves page position",
          );
          if (engine !== "webkit") {
            await page.mouse.wheel(0, 120);
            await page.waitForTimeout(250);
            assert.ok(
              (await page.evaluate(() => window.scrollY)) > position,
              "Closing restores page scrolling",
            );
          }
          await tapToggle();
          await nav
            .getByRole("link", { name: "Raclettes", exact: true })
            .click();
          await page.waitForURL(server.base + "/raclettes");
          assert.equal(
            await page
              .getByRole("button", { name: "Ouvrir le menu", exact: true })
              .getAttribute("aria-expanded"),
            "false",
          );
          assert.notEqual(
            await page.evaluate(() => document.documentElement.style.overflowY),
            "hidden",
          );
        }
        await page.close();
        console.log(
          `${engine} ${width}: menu après défilement, fermeture et navigation validés`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
