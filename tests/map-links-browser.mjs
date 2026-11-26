import assert from "node:assert/strict";
import { devices } from "playwright";
import { launchBrowser } from "./helpers/browser.mjs";
import { startTestServer } from "./helpers/server.mjs";

const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      const desktop = await browser.newContext({
        viewport: { width: 1440, height: 1000 },
      });
      await desktop.route("https://www.google.com/**", (route) =>
        route.fulfill({ contentType: "text/html", body: "Maps test" }),
      );
      const page = await desktop.newPage();
      await page.goto(server.base, { waitUntil: "networkidle" });
      const opened = page.waitForEvent("popup");
      await page.locator(".boutique-map").click();
      const popup = await opened;
      await popup.waitForLoadState();
      const url = new URL(popup.url());
      assert.equal(url.hostname, "www.google.com");
      assert.equal(url.searchParams.get("api"), "1");
      assert.equal(
        url.searchParams.get("query"),
        "Fromagerie Guichard, 18 rue Guichard, 94230 Cachan",
      );
      assert.equal(
        await page.locator(".map-app-dialog").evaluate((el) => el.open),
        false,
      );
      await desktop.close();
      console.log(`${engine}: desktop opens Google Maps directly`);

      for (const [name, device, apple] of [
        ["iPhone", devices["iPhone 13"], true],
        ["Android", devices["Pixel 7"], false],
      ]) {
        const context = await browser.newContext({
          ...device,
          reducedMotion: "reduce",
        });
        const page = await context.newPage();
        await page.goto(server.base, { waitUntil: "networkidle" });
        await page.locator(".boutique-map").tap();
        const dialog = page.getByRole("dialog", { name: "Votre itinéraire" });
        await dialog.waitFor();
        assert.equal(await dialog.locator("nav a").count(), apple ? 3 : 2);
        assert.equal(
          await dialog.getByRole("link", { name: "Plans (Apple)" }).count(),
          apple ? 1 : 0,
        );
        for (const link of await dialog.locator("nav a").all()) {
          const url = new URL(await link.getAttribute("href"));
          const destination =
            url.searchParams.get("destination") || url.searchParams.get("ll");
          assert.equal(destination, "48.794184,2.3365526");
        }
        assert.equal(
          await page.evaluate(() => document.documentElement.style.overflowY),
          "hidden",
        );
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        await page.waitForFunction(
          () => document.documentElement.style.overflowY === "",
        );
        assert.equal(
          await page
            .locator(".boutique-map")
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.locator(".boutique-map").tap();
        await dialog.getByRole("button", { name: "Annuler" }).tap();
        await dialog.waitFor({ state: "hidden" });
        await page.waitForFunction(
          () => document.documentElement.style.overflowY === "",
        );
        await page.locator(".boutique-map").tap();
        await context.route("https://waze.com/**", (route) =>
          route.fulfill({ contentType: "text/html", body: "Waze test" }),
        );
        await dialog.getByRole("link", { name: "Waze", exact: true }).tap();
        await page.waitForURL("https://waze.com/**");
        assert.equal(
          new URL(page.url()).searchParams.get("ll"),
          "48.794184,2.3365526",
        );
        await context.close();
        console.log(
          `${engine}: ${name} app choices, destinations, keyboard, focus, cancel and navigation verified`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
