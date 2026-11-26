import assert from "node:assert/strict";
import { startTestServer } from "./helpers/server.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
const server = await startTestServer();
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const mobile of [false, true]) {
        const page = await browser.newPage({
          viewport: { width: mobile ? 390 : 1440, height: 1000 },
          hasTouch: mobile,
          isMobile: mobile,
        });
        for (const route of ["/plateaux", "/raclettes", "/fondues"]) {
          await page.goto(`${server.base}${route}`);
          if (route === "/plateaux")
            await page
              .getByRole("radio", { name: "dînatoire", exact: true })
              .check();
          const checkbox = page.getByRole("checkbox", { name: /Charcuterie/ });
          await checkbox.scrollIntoViewIfNeeded();
          const add = page.getByRole("button", {
            name: "Ajouter au panier",
            exact: true,
          });
          const top = () =>
            add.evaluate((e) => e.getBoundingClientRect().top + scrollY);
          const before = await top();
          const rect = await checkbox.boundingBox();
          const note = page.locator(".meal-price-note[data-inactive]");
          assert.equal(await note.count(), 1);
          const label = page.locator(".meal-extra").filter({ has: checkbox });
          if (mobile) await label.tap();
          else await label.click();
          assert.equal(
            await checkbox.isChecked(),
            true,
            "Whole row toggles once",
          );
          assert.ok(
            Math.abs((await top()) - before) < 1,
            "Unpriced supplement must not move the purchase button",
          );
          assert.equal(
            await page.locator(".meal-price-note[data-inactive]").count(),
            0,
          );
          assert.equal(
            await checkbox.evaluate((e) => getComputedStyle(e).borderStyle),
            "solid",
          );
          assert.equal((await checkbox.boundingBox()).height, rect.height);
          await page.waitForTimeout(170);
          assert.equal(
            await label
              .locator(".meal-extra-control svg")
              .evaluate((e) => getComputedStyle(e).transform),
            "none",
            "Tick stays centred without jumping",
          );
          if (mobile) await label.tap();
          else await label.click();
          assert.equal(await checkbox.isChecked(), false);
          assert.ok(Math.abs((await top()) - before) < 1);
          await checkbox.focus();
          await page.keyboard.press("Space");
          assert.equal(
            await checkbox.isChecked(),
            true,
            "Keyboard toggle is preserved",
          );
          await page.keyboard.press("Space");
          assert.equal(await checkbox.isChecked(), false);
          assert.equal(
            await checkbox.evaluate((e) => getComputedStyle(e).borderStyle),
            "dotted",
          );
          console.log(
            `${engine} ${mobile ? "touch" : "mouse"} ${route}: stable layout, row/keyboard toggle and centred tick verified`,
          );
        }
        await page.close();
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
