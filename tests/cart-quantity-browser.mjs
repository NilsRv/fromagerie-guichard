import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [320, 390, 1440]) {
        const page = await browser.newPage({
          viewport: { width, height: 850 },
          reducedMotion: "reduce",
        });
        await page.addInitScript(() =>
          localStorage.setItem(
            "guichard-cart",
            JSON.stringify([
              { id: "plateau", option: "4/5 personnes", quantity: 2 },
              { id: "plateau", option: "6/8 personnes", quantity: 1 },
            ]),
          ),
        );
        await page.goto(`${server.base}/commande`);
        await page.locator(".cart-button").click();
        assert.equal(
          await page.locator(".clear-cart, .remove-item, .cart-tools").count(),
          0,
        );
        const first = page.locator("[data-cart-decrease]").first();
        const icon = () => first.locator("svg").getAttribute("class");
        assert.match(await icon(), /minus/);
        await first.click();
        assert.equal(
          await page.locator(".quantity > span").first().innerText(),
          "1",
        );
        assert.match(await icon(), /trash/);
        assert.match(await first.getAttribute("aria-label"), /^Retirer /);
        assert.equal(await first.isEnabled(), true);
        await page
          .locator(".quantity")
          .first()
          .locator("button")
          .last()
          .click();
        assert.match(await icon(), /minus/);
        await first.click();
        await first.click();
        assert.equal(await page.locator(".cart-line").count(), 1);
        assert.match(await icon(), /trash/);
        await page.waitForFunction(() =>
          document.activeElement?.hasAttribute("data-cart-decrease"),
        );
        const overflow = await page
          .locator(".cart-dialog")
          .evaluate((e) => e.scrollWidth > e.clientWidth);
        assert.equal(overflow, false);
        await first.click();
        await page
          .locator(".cart-dialog")
          .getByRole("heading", { name: "Votre panier est vide" })
          .waitFor();
        assert.deepEqual(
          await page.evaluate(() =>
            JSON.parse(localStorage.getItem("guichard-cart")),
          ),
          [],
        );
        await page.waitForFunction(
          () =>
            document.activeElement?.getAttribute("aria-label") ===
            "Fermer le panier",
        );
        console.log(
          `${engine} ${width}px: minus/trash switch, increment, deletion, focus and persistence verified`,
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
