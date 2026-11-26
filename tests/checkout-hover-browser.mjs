import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 1000 },
      });
      await page.addInitScript(() =>
        localStorage.setItem(
          "guichard-cart",
          JSON.stringify([
            { id: "plateau", option: "4/5 personnes", quantity: 1 },
          ]),
        ),
      );
      await page.goto(`${server.base}/commande`);
      const input = page.locator("#customer-name");
      await input.waitFor();
      await page.evaluate(() => document.fonts.ready);
      async function checkInk(control, expected) {
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        const state = await control.evaluate((element) => ({
          transition: getComputedStyle(element).transitionProperty,
          color: getComputedStyle(element).borderTopColor,
          svg: decodeURIComponent(
            element.style.getPropertyValue("--round-self-contour"),
          ),
        }));
        assert.ok(
          !state.transition.includes("border-color"),
          "SVG ink must not wait for a native border transition",
        );
        assert.equal(state.color, expected);
        assert.ok(
          state.svg.includes(expected),
          "Dots adopt the final ink colour within two frames",
        );
      }
      await input.hover();
      await checkInk(input, "rgb(164, 150, 135)");
      await input.focus();
      await checkInk(input, "rgb(81, 58, 49)");
      const day = page.locator("[data-pickup-day]:not(:disabled)").first();
      await day.hover();
      await checkInk(day, "rgb(81, 58, 49)");
      await day.click();
      assert.equal(await day.getAttribute("aria-pressed"), "true");
      console.log(
        `${engine}: input hover/focus and calendar ink update without waiting for the background fade`,
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
