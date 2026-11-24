import { pickupDays } from "../shared/domain/pickup.ts";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { devices } from "playwright";
import { launchBrowser } from "../tests/helpers/browser.mjs";
import { startTestServer } from "../tests/helpers/server.mjs";
const server = await startTestServer();
await mkdir(".playwright", { recursive: true });
try {
  for (const engine of ["chromium", "webkit"]) {
    const browser = await launchBrowser(engine);
    try {
      for (const width of [320, 390, 768, 1440]) {
        const page = await browser.newPage({
          ...(width < 751 ? devices["iPhone 13"] : {}),
          viewport: { width, height: width < 751 ? 844 : 900 },
          reducedMotion: "reduce",
        });
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        const now = new Date("2026-11-24T16:00:00Z");
        await page.clock.install({ time: now });
        // The availability endpoint must use the same clock as the browser.
        // Otherwise the real server date can truncate the final test week.
        await page.route("**/api/pickup/availability", (route) =>
          route.fulfill({ json: pickupDays(now) }),
        );
        await page.goto(server.base + "/plateaux");
        await page.locator(".cart-button").waitFor();
        await page.evaluate(
          () =>
            new Promise((resolve) =>
              requestAnimationFrame(() => requestAnimationFrame(resolve)),
            ),
        );
        await page.evaluate(() =>
          localStorage.setItem(
            "guichard-cart",
            JSON.stringify([
              {
                id: "plateau",
                option: "4/5 personnes",
                quantity: 1,
                customization: {
                  occasion: "fin-de-repas",
                  extras: [],
                  comment: "Sans bleu",
                },
              },
            ]),
          ),
        );
        await page.reload();
        await page.locator(".cart-button").click();
        await page
          .getByRole("button", { name: "Préparer mon retrait", exact: true })
          .click();
        await page.waitForURL(server.base + "/commande");
        await page.locator(".checkout-layout").waitFor();
        assert.equal(
          (await page.request.get(server.base + "/commande")).status(),
          200,
        );
        if (width >= 1024) {
          const composition = await page.evaluate(() => ({
            left: document
              .querySelector(".checkout-main")
              .getBoundingClientRect().right,
            right: document
              .querySelector(".order-summary")
              .getBoundingClientRect().left,
            sticky: getComputedStyle(document.querySelector(".order-summary"))
              .position,
          }));
          assert.ok(composition.left < composition.right);
          assert.equal(composition.sticky, "sticky");
        }
        const header = await page.evaluate(() => {
          const brand = document
            .querySelector(".header-checkout .brand")
            .getBoundingClientRect();
          const back = document
            .querySelector(".checkout-back")
            .getBoundingClientRect();
          const cart = document
            .querySelector(".checkout-cart")
            .getBoundingClientRect();
          return {
            center: brand.left + brand.width / 2,
            viewport: innerWidth,
            backRight: back.right,
            brandLeft: brand.left,
            brandRight: brand.right,
            cartLeft: cart.left,
          };
        });
        assert.ok(Math.abs(header.center - header.viewport / 2) < 2);
        assert.ok(header.backRight < header.brandLeft);
        assert.ok(header.brandRight < header.cartLeft);
        assert.equal(await page.locator(".checkout-page-kicker").count(), 0);
        assert.equal(await page.locator(".header-checkout .nav").count(), 0);
        assert.ok(await page.locator(".checkout-cart .cart-word").isVisible());
        if (width >= 1024) {
          await page.evaluate(() => window.scrollTo(0, 0));
          const initialTop = await page
            .locator(".order-summary")
            .evaluate((node) => node.getBoundingClientRect().top);
          await page.evaluate(() => window.scrollTo(0, 40));
          await page.evaluate(
            () =>
              new Promise((resolve) =>
                requestAnimationFrame(() => requestAnimationFrame(resolve)),
              ),
          );
          const scrolledTop = await page
            .locator(".order-summary")
            .evaluate((node) => node.getBoundingClientRect().top);
          assert.ok(
            Math.abs(initialTop - scrolledTop) < 1,
            "Le récap doit être calé dès le chargement",
          );
          await page.evaluate(() => window.scrollTo(0, 0));
        }
        const edges = await page.evaluate(() => {
          const date = document
            .querySelector(".pickup-days-row")
            .getBoundingClientRect();
          const slots = [
            ...document.querySelectorAll(".checkout-slot > span"),
          ].map((node) => node.getBoundingClientRect());
          return {
            dateLeft: date.left,
            dateRight: date.right,
            firstLeft: slots[0].left,
            lastRight: slots.at(-1).right,
          };
        });
        assert.ok(
          Math.abs(edges.dateLeft - edges.firstLeft) < 1,
          "Matin doit être aligné sur le champ de date",
        );
        assert.ok(
          Math.abs(edges.dateRight - edges.lastRight) < 1,
          "Après-midi doit être aligné sur le champ de date",
        );
        const date = page.locator("#pickup-date");
        assert.equal(await date.getAttribute("data-value"), "2026-11-25");
        assert.equal(
          await page.getByRole("radio", { name: /^matin /i }).isDisabled(),
          true,
        );
        assert.equal(
          await page.getByRole("radio", { name: /^après-midi /i }).isChecked(),
          true,
        );
        assert.equal(
          await date.locator('[data-date="2026-11-24"]').isDisabled(),
          true,
        );
        assert.equal(
          await date
            .getByRole("button", { name: "Semaine précédente" })
            .isDisabled(),
          true,
        );
        assert.equal(
          await date.locator('[aria-current="date"]').getAttribute("data-date"),
          "2026-11-24",
        );
        assert.equal(await date.locator("[data-pickup-day]").count(), 7);
        assert.equal(await page.getByRole("dialog").count(), 0);
        if (width >= 1024) {
          const day = date.locator('[data-date="2026-11-26"]');
          const bounds = await day.boundingBox();
          await day.hover();
          assert.equal(
            await day.evaluate((el) => getComputedStyle(el).backgroundColor),
            "rgb(237, 233, 222)",
          );
          assert.deepEqual(await day.boundingBox(), bounds);
          const disabledDay = date.locator('[data-date="2026-11-24"]');
          const before = await disabledDay.evaluate(
            (el) => getComputedStyle(el).backgroundColor,
          );
          await disabledDay.hover();
          assert.equal(
            await disabledDay.evaluate(
              (el) => getComputedStyle(el).backgroundColor,
            ),
            before,
          );
        }
        await date.locator('[data-date="2026-11-26"]').click();
        assert.equal(
          await page.getByRole("radio", { name: /^matin /i }).isChecked(),
          true,
        );
        assert.equal(
          await page.getByRole("radio", { name: /^après-midi /i }).isDisabled(),
          true,
        );
        await date.locator('[data-date="2026-11-26"]').press("ArrowRight");
        assert.equal(
          await page.evaluate(() => document.activeElement.dataset.date),
          "2026-11-27",
        );
        await date.getByRole("button", { name: "Semaine suivante" }).click();
        assert.equal(
          await date.locator('[data-date="2026-11-30"]').isDisabled(),
          true,
        );
        await date.getByRole("button", { name: "Semaine suivante" }).click();
        await date.getByRole("button", { name: "Semaine suivante" }).click();
        assert.equal(
          await date.locator('[data-date="2026-12-16"]').isDisabled(),
          true,
        );
        assert.equal(
          await date
            .getByRole("button", { name: "Semaine suivante" })
            .isDisabled(),
          true,
        );
        await date.locator('[data-date="2026-12-15"]').click();
        assert.equal(await date.getAttribute("data-value"), "2026-12-15");
        assert.equal(
          await page
            .getByRole("button", {
              name: "Confirmer et payer ma commande",
              exact: true,
            })
            .isDisabled(),
          false,
        );
        await page.locator(".checkout-pickup").scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `.playwright/pickup-inline-${engine}-${width}.png`,
        });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.screenshot({
          path: `.playwright/checkout-${engine}-${width}-slot.png`,
        });
        await page.locator("#customer-name").fill("Client démonstration");
        await page.locator("#customer-name").press("Enter");
        assert.equal(
          await page
            .locator("#customer-email")
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.locator("#customer-email").press("Enter");
        assert.equal(
          await page
            .locator("#customer-phone")
            .evaluate((el) => el === document.activeElement),
          true,
        );
        await page.locator("#customer-phone").press("Enter");
        assert.equal(
          await date.evaluate((el) => el.contains(document.activeElement)),
          true,
        );
        await page.locator("#customer-phone").focus();
        await page.keyboard.press(engine === "webkit" ? "Alt+Tab" : "Tab");
        assert.equal(
          await date.evaluate((el) => el.contains(document.activeElement)),
          true,
        );
        await page.keyboard.press(
          engine === "webkit" ? "Alt+Shift+Tab" : "Shift+Tab",
        );
        assert.equal(
          await page
            .locator("#customer-phone")
            .evaluate((el) => el === document.activeElement),
          true,
        );

        await page.locator("#customer-email").fill("invalide");
        assert.equal(
          await page
            .locator("#customer-email")
            .evaluate((el) => el.checkValidity()),
          false,
        );
        await page.locator("#customer-email").fill("client@example.test");
        await page.locator("#customer-phone").fill("0612345678");
        await page
          .locator("#pickup-note")
          .fill("Je passerai en début de matinée.");
        await page.screenshot({
          path: `.playwright/checkout-${engine}-${width}-contact.png`,
        });
        await page
          .getByRole("button", { name: "Modifier", exact: true })
          .click();
        await page
          .getByRole("button", { name: "Préparer mon retrait", exact: true })
          .click();
        assert.equal(
          await page.locator("#customer-email").inputValue(),
          "client@example.test",
        );
        assert.equal(await date.getAttribute("data-value"), "2026-12-15");
        assert.equal(
          await page.locator("#pickup-note").inputValue(),
          "Je passerai en début de matinée.",
        );
        await page.locator(".checkout-bottom .button").scrollIntoViewIfNeeded();
        const layout = await page.evaluate(() => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          readOnly: [...document.querySelectorAll(".payment-card input")].every(
            (input) => input.readOnly,
          ),
        }));
        if (width >= 1024) {
          const summary = await page.evaluate(() => {
            const list = document.querySelector(".order-summary-lines");
            const clones = Array.from({ length: 12 }, () =>
              list.firstElementChild.cloneNode(true),
            );
            clones.forEach((node) => list.append(node));
            const footer = document.querySelector(".order-summary-footer");
            const before = footer.getBoundingClientRect();
            list.scrollTop = list.scrollHeight;
            const after = footer.getBoundingClientRect();
            const result = {
              scrollable: list.scrollHeight > list.clientHeight,
              visible: after.bottom <= innerHeight && after.top > 0,
              stable: before.top === after.top,
              scrolled: list.scrollTop > 0,
            };
            clones.forEach((node) => node.remove());
            return result;
          });
          assert.deepEqual(summary, {
            scrollable: true,
            visible: true,
            stable: true,
            scrolled: true,
          });
        }
        assert.equal(layout.overflow, false);
        assert.equal(layout.readOnly, false);
        assert.equal(await page.locator(".order-discount").count(), 0);
        assert.equal(new URL(page.url()).pathname, "/commande");
        assert.equal(await page.locator(".cart-dialog").count(), 0);
        if (width < 1024) {
          await page.locator(".order-summary-toggle").click();
          assert.equal(
            await page.locator(".order-item").first().isVisible(),
            true,
          );
        }
        assert.deepEqual(errors, []);
        await page.close();
        console.log(
          `PASS ${engine} ${width}px: délai, fermetures, J+21, e-mail, brouillon conservé et bouton visible.`,
        );
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
