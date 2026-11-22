import assert from "node:assert/strict";
import { launchBrowser } from "../tests/helpers/browser.mjs";
import { startTestServer } from "../tests/helpers/server.mjs";

for (const engine of ["chromium", "webkit"]) {
  const server = await startTestServer();
  const browser = await launchBrowser(engine);
  try {
    for (const width of [390, 1440]) {
      const page = await browser.newPage({
        viewport: { width, height: 950 },
        reducedMotion: width === 390 ? "reduce" : "no-preference",
      });
      try {
        await page.goto(server.base + "/plateaux");
        await page.locator(".plateau-form").waitFor();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        await page.evaluate(() =>
          localStorage.setItem(
            "guichard-cart",
            JSON.stringify(
              Array.from({ length: 10 }, (_, index) => ({
                id: "plateau",
                option: "4/5 personnes",
                quantity: 1,
                customization: {
                  occasion: "fin-de-repas",
                  extras: [],
                  comment: `Plateau ${index + 1}`,
                },
              })),
            ),
          ),
        );
        await page.reload();
        const add = page.getByRole("button", {
          name: "Ajouter au panier",
          exact: true,
        });
        const format = page.getByRole("radio", {
          name: "6/8 personnes",
          exact: true,
        });
        await format.check();
        await page.locator(".meal-comment textarea").fill("Sans bleu");
        await add.scrollIntoViewIfNeeded();
        await add.evaluate((button) =>
          button.addEventListener(
            "pointerdown",
            () => {
              window.cartAdditionScroll = window.scrollY;
            },
            { once: true },
          ),
        );
        await add.click();
        const position = await page.evaluate(() => window.cartAdditionScroll);
        await page.locator(".cart-toast").waitFor();
        assert.equal(await page.locator(".cart-dialog").count(), 0);
        assert.equal(
          await add.evaluate((el) => el === document.activeElement),
          true,
        );
        await page
          .locator(".cart-toast")
          .evaluate((el) =>
            Promise.all(
              el.getAnimations().map((animation) => animation.finished),
            ),
          );
        await page.screenshot({
          path: `.playwright/cart-toast-${engine}-${width}.png`,
        });
        await page
          .getByRole("button", { name: "Voir le panier", exact: true })
          .click();
        await page.locator(".cart-dialog[open]").waitFor();
        const recent = page.locator('.cart-line[data-recent="true"]');
        assert.equal(await recent.count(), 1);
        assert.match(await recent.innerText(), /6\/8 personnes/);
        assert.match(await recent.innerText(), /Sans bleu/);
        await page.waitForFunction(() => {
          const line = document
            .querySelector('.cart-line[data-recent="true"]')
            .getBoundingClientRect();
          const list = document
            .querySelector(".cart-lines")
            .getBoundingClientRect();
          return line.top >= list.top && line.bottom <= list.bottom;
        });
        assert.equal(
          await page.locator(".cart-lines").evaluate((el) => el.scrollTop > 0),
          true,
        );
        await page.screenshot({
          path: `.playwright/cart-added-${engine}-${width}.png`,
        });
        await page
          .getByRole("button", { name: "Fermer le panier", exact: true })
          .click();
        await page.locator(".cart-dialog").waitFor({ state: "detached" });
        assert.ok(
          Math.abs((await page.evaluate(() => window.scrollY)) - position) <= 2,
          `scroll before ${position}, after ${await page.evaluate(() => window.scrollY)}`,
        );
        assert.equal(await format.isChecked(), true);
        assert.equal(
          await page.locator(".meal-comment textarea").inputValue(),
          "Sans bleu",
        );
        assert.equal(
          await page
            .locator(".cart-button")
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await add.press("Enter");
        await page.locator(".cart-toast").waitFor();
        assert.equal(await page.locator(".cart-toast").count(), 1);
        await page
          .getByRole("button", { name: "Voir le panier", exact: true })
          .click();
        await page.locator(".cart-dialog").waitFor();
        assert.equal(
          await page
            .locator('.cart-line[data-recent="true"] .quantity > span')
            .innerText(),
          "2",
        );
        await page.keyboard.press("Escape");
        await page.locator(".cart-dialog").waitFor({ state: "detached" });
        await add.click();
        await add.press("Enter");
        assert.equal(await page.locator(".cart-toast").count(), 1);
        await page
          .getByRole("button", { name: "Fermer la notification", exact: true })
          .click();
        await page.locator(".cart-toast").waitFor({ state: "detached" });
        await page.locator(".cart-button").click();
        assert.equal(await page.locator(".cart-line[data-recent]").count(), 0);
        assert.equal(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          true,
        );
        await page.screenshot({
          path: `.playwright/cart-addition-${engine}-${width}.png`,
        });
        if (width === 1440) {
          await page.keyboard.press("Escape");
          await page.locator(".cart-dialog").waitFor({ state: "detached" });
          await add.click();
          const toast = page.locator(".cart-toast");
          await toast.hover();
          await page.waitForTimeout(5200);
          assert.equal(await toast.count(), 1, "hover pauses expiry");
          await page.mouse.move(0, 0);
          await toast.waitFor({ state: "detached", timeout: 6000 });
          await add.click();
          await page
            .getByRole("button", { name: "Voir le panier", exact: true })
            .focus();
          await page.waitForTimeout(5200);
          assert.equal(await toast.count(), 1, "keyboard focus pauses expiry");
          await page
            .getByRole("button", { name: "Voir le panier", exact: true })
            .press("Escape");
          await toast.waitFor({ state: "detached" });
        }
        console.log(
          `PASS ${engine} ${width}px: ajout visible, panier rempli, sélection et scroll conservés, clavier et ajout répété.`,
        );
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
    await server.close();
  }
}
