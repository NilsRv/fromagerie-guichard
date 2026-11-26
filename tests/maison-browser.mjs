import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const context = await browser.newContext({ reducedMotion: "reduce" });
      for (const alias of ["/contact", "/a-propos"]) {
        const response = await context.request.get(
          `${server.base}${alias}?ref=test`,
          { maxRedirects: 0 },
        );
        assert.equal(response.status(), 301);
        assert.equal(response.headers().location, "/la-maison?ref=test");
      }
      for (const width of [1440, 768, 390, 320]) {
        const page = await context.newPage();
        await page.setViewportSize({ width, height: 1000 });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        await page.goto(`${server.base}/la-maison`, {
          waitUntil: "networkidle",
        });
        assert.equal(await page.locator("h1").count(), 1);
        assert.equal(
          await page.title(),
          "La maison — Fromagerie Guichard, Cachan",
        );
        assert.equal(
          await page.locator('header a[href="/la-maison"]').count(),
          1,
        );
        assert.equal(
          await page.locator('a[href="/contact"],a[href="/a-propos"]').count(),
          0,
        );
        assert.equal(await page.locator(".boutique-hours-period").count(), 4);
        assert.equal(
          await page.locator(".boutique-phone").getAttribute("href"),
          "tel:+33146642610",
        );
        assert.equal(
          await page.locator(".boutique-copy h2").innerText(),
          "Nous trouver.",
        );
        await page.locator('.maison-links a[href="#venir"]').click();
        await page.waitForTimeout(100);
        const top = (await page.locator("#venir").boundingBox()).y;
        assert.ok(
          top >= 60,
          "Address and hours are not hidden under navigation",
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
          `${engine} ${width}px: merged page, unique navigation, contact details and anchor verified`,
        );
      }
      await context.close();
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
