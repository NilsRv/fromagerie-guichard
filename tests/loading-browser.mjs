import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [390, 1440]) {
        for (const initial of [true, false]) {
          const page = await browser.newPage({
            viewport: { width, height: 900 },
          });
          let release;
          const gate = new Promise((resolve) => {
            release = resolve;
          });
          try {
            await page.addInitScript(() =>
              localStorage.setItem(
                "guichard-cart",
                JSON.stringify([
                  { id: "plateau", option: "4/5 personnes", quantity: 1 },
                ]),
              ),
            );
            await page.route("**/assets/Checkout-*.js", async (route) => {
              await gate;
              await route.continue();
            });
            await page.goto(
              `${server.base}${initial ? "/commande" : "/plateaux"}`,
              { waitUntil: "domcontentloaded" },
            );
            if (!initial) {
              await page.locator(".cart-button").click();
              await page
                .getByRole("button", {
                  name: "Préparer mon retrait",
                  exact: true,
                })
                .click();
            }
            await page.locator(".page-loading").waitFor();
            const loading = await page.evaluate(() => ({
              footerTop:
                document.querySelector(".footer")?.getBoundingClientRect()
                  .top ?? null,
              height: innerHeight,
              loadingHeight: document
                .querySelector(".page-loading")
                .getBoundingClientRect().height,
              text: document.querySelector(".page-loading").textContent,
            }));
            assert.ok(
              loading.footerTop === null ||
                loading.footerTop >= loading.height - 1,
              "Footer remains outside the viewport during loading",
            );
            assert.ok(loading.loadingHeight >= loading.height - 100);
            assert.equal(
              loading.text,
              "",
              "No loading text flashes before the content",
            );
            release();
            await page.locator("#customer-name").waitFor();
            await page.locator(".page-loading").waitFor({ state: "detached" });
            assert.ok(
              await page
                .locator(".footer")
                .evaluate((e) => e.getBoundingClientRect().top >= innerHeight),
              "Footer stays below the completed form",
            );
            console.log(
              `${engine} ${width}px ${initial ? "initial load" : "in-app navigation"}: no footer flash with delayed checkout module`,
            );
          } finally {
            release();
            await page.close();
          }
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
