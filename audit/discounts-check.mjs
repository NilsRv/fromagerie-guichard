import assert from "node:assert/strict";
import { mkdir, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { launchBrowser } from "../tests/helpers/browser.mjs";
import { startTestServer } from "../tests/helpers/server.mjs";
await mkdir(".playwright", { recursive: true });
for (const engine of ["chromium", "webkit"]) {
  const browser = await launchBrowser(engine);
  try {
    for (const width of [390, 1440]) {
      const server = await startTestServer();
      const page = await browser.newPage({
        viewport: { width, height: 950 },
        reducedMotion: "reduce",
      });
      try {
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
              { id: "plateau", option: "4/5 personnes", quantity: 1 },
            ]),
          ),
        );
        await page.reload();
        await page.locator(".cart-button").click();
        await page
          .getByRole("button", { name: "Préparer mon retrait", exact: true })
          .click();
        await page.locator(".checkout-layout").waitFor();
        const total = page.locator(".order-total dd");
        async function apply(code) {
          await page.locator("[data-discount-input]").fill(code);
          await page
            .getByRole("button", { name: "Appliquer", exact: true })
            .click();
          await page.locator(".discount-code-token").waitFor();
        }
        async function remove() {
          await page.getByRole("button", { name: "Retirer le code" }).click();
          await page.locator("[data-discount-input]").waitFor();
        }
        await page.locator("[data-discount-input]").fill("inconnu");
        await page.locator("[data-discount-input]").press("Enter");
        await page.locator(".discount-code .field-error").waitFor();
        assert.match(await total.innerText(), /35/);
        assert.equal(await page.locator(".payment-card").count(), 1);
        await apply("guichard10");
        assert.match(await total.innerText(), /31,50/);
        assert.match(
          await page.locator(".order-discount dd").innerText(),
          /3,50/,
        );
        await remove();
        assert.equal(await page.locator(".order-discount").count(), 0);
        await apply("BIENVENUE5");
        assert.match(await total.innerText(), /30/);
        await remove();
        await apply("BON50");
        assert.equal(await page.locator(".payment-card").count(), 0);
        assert.match(await total.innerText(), /^0\s*€/);
        await page
          .getByRole("button", { name: "Confirmer ma commande", exact: true })
          .waitFor();
        assert.match(await page.locator(".discount-balance").innerText(), /15/);
        await page
          .getByRole("button", { name: "Modifier", exact: true })
          .click();
        await page
          .getByRole("button", { name: /^Augmenter/ })
          .first()
          .click();
        await page
          .getByRole("button", { name: "Préparer mon retrait", exact: true })
          .click();
        await page.waitForFunction(() =>
          document.querySelector(".order-total dd")?.textContent.includes("20"),
        );
        assert.equal(await page.locator(".payment-card").count(), 1);
        assert.match(await page.locator(".order-credit dd").innerText(), /50/);
        await remove();
        assert.match(await total.innerText(), /70/);
        await apply("BON100");
        assert.equal(await page.locator(".payment-card").count(), 0);
        await page.locator("#customer-name").fill("Client code test");
        await page.locator("#customer-email").fill("client@example.test");
        await page.locator("#customer-phone").fill("0612345678");
        await page.locator("#billing-address").fill("18 rue de Test");
        await page.locator("#billing-postal-code").fill("94230");
        await page.locator("#billing-city").fill("Cachan");
        await page.locator(".consent input").check();
        await page.locator(".discount-code").scrollIntoViewIfNeeded();
        await page.screenshot({
          path: `.playwright/discount-${engine}-${width}.png`,
        });
        let payload;
        page.on("request", (req) => {
          if (req.url().endsWith("/api/orders")) payload = req.postDataJSON();
        });
        await page
          .getByRole("button", { name: "Confirmer ma commande", exact: true })
          .click();
        await page.locator(".receipt").waitFor();
        assert.match(
          await page.locator(".receipt-demo").innerText(),
          /Aucun paiement requis/,
        );
        assert.deepEqual(payload.payment, {
          method: "none",
          mode: "simulation",
        });
        assert.equal(payload.discountCode, "BON100");
        const reference = await page.locator(".receipt > .eyebrow").innerText();
        const repeat = await page.request.post(server.base + "/api/orders", {
          data: payload,
        });
        assert.equal((await repeat.json()).reference, reference);
        const quoteResponse = await page.request.post(
          server.base + "/api/discounts/quote",
          {
            data: {
              code: "BON100",
              items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
            },
          },
        );
        const quote = await quoteResponse.json();
        assert.equal(quote.total, 5);
        assert.equal(quote.creditApplied, 30);
        const uses = await readdir(path.join(server.dir, "voucher-uses"));
        assert.equal(uses.length, 1);
        const useText = await readFile(
          path.join(server.dir, "voucher-uses", uses[0]),
          "utf8",
        );
        assert.equal(useText.includes("client@example.test"), false);
        if (engine === "chromium" && width === 1440) {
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
                { id: "plateau", option: "4/5 personnes", quantity: 1 },
              ]),
            ),
          );
          await page.reload();
          await page.locator(".cart-button").click();
          await page
            .getByRole("button", { name: "Préparer mon retrait", exact: true })
            .click();
          await page.locator(".checkout-layout").waitFor();
          await apply("BON50");
          const other = await page.request.post(server.base + "/api/orders", {
            data: {
              ...payload,
              requestId: crypto.randomUUID(),
              discountCode: "BON50",
              items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
            },
          });
          assert.equal(other.status(), 201);
          await page.locator("#customer-name").fill("Client solde modifié");
          await page.locator("#customer-email").fill("client@example.test");
          await page.locator("#customer-phone").fill("0612345678");
          await page.locator("#billing-address").fill("18 rue de Test");
          await page.locator("#billing-postal-code").fill("94230");
          await page.locator("#billing-city").fill("Cachan");
          await page.locator(".consent input").check();
          await page
            .getByRole("button", { name: "Confirmer ma commande", exact: true })
            .click();
          await page.waitForFunction(() =>
            document
              .querySelector(".order-total dd")
              ?.textContent.includes("20"),
          );
          assert.equal(await page.locator(".payment-card").count(), 1);
          assert.equal(await page.locator(".receipt").count(), 0);
        }
        console.log(
          `PASS ${engine} ${width}px: codes, suppression, panier modifié, total nul sans CB, confirmation et solde idempotent.`,
        );
      } finally {
        await page.close();
        await server.close();
      }
    }
  } finally {
    await browser.close();
  }
}
