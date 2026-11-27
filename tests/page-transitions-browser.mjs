import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const reducedMotion of ["no-preference", "reduce"]) {
        const page = await browser.newPage({
          viewport: { width: 1440, height: 1000 },
          reducedMotion,
        });
        await page.goto(server.base + "/plateaux");
        await page.locator("h1").waitFor();
        await page.evaluate(() => document.fonts.ready);
        assert.equal(
          await page
            .locator("#main")
            .evaluate((el) => el.getAnimations().length),
          0,
          "No animation on initial load",
        );
        await page.evaluate(() =>
          window.scrollTo({ top: 400, behavior: "instant" }),
        );
        await page.waitForTimeout(80);
        const previousScroll = await page.evaluate(() => scrollY);
        const header = await page.locator(".header").boundingBox();
        for (const route of ["/raclettes", "/fondues", "/la-maison", "/"]) {
          const state = await page.evaluate(async (route) => {
            document.querySelector(`.header a[href="${route}"]`).click();
            await new Promise(requestAnimationFrame);
            const main = document.querySelector("#main");
            return {
              scroll: scrollY,
              animations: main.getAnimations().length,
              focused: document.activeElement === main,
              overflow: document.documentElement.scrollWidth > innerWidth,
              snapshots: document.querySelectorAll(".page-return-snapshot")
                .length,
            };
          }, route);
          assert.equal(
            state.scroll,
            0,
            `${route}: scroll restored before painting`,
          );
          assert.equal(state.animations, reducedMotion === "reduce" ? 0 : 1);
          assert.equal(state.focused, true);
          assert.equal(state.overflow, false);
          assert.equal(state.snapshots, 0);
          const nextHeader = await page.locator(".header").boundingBox();
          assert.ok(
            Math.abs(nextHeader.y - header.y) < 1,
            "Navbar stays still",
          );
        }
        await page.waitForFunction(
          () => document.querySelector("#main").getAnimations().length === 0,
        );
        assert.equal(
          await page
            .locator("#main")
            .evaluate((el) => el.getAnimations().length),
          0,
          "Animations released after rapid navigation",
        );
        for (let i = 0; i < 4; i++) await page.goBack();
        await page.waitForTimeout(340);
        assert.equal(new URL(page.url()).pathname, "/plateaux");
        assert.ok(
          Math.abs((await page.evaluate(() => scrollY)) - previousScroll) < 2,
          "Back restores saved scroll",
        );
        await page.reload();
        await page.locator("h1").waitFor();
        assert.equal(
          await page
            .locator("#main")
            .evaluate((el) => el.getAnimations().length),
          0,
        );
        console.log(
          `${engine} ${reducedMotion}: navigation, rapid clicks, fixed navbar, back scroll and reload verified`,
        );
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
