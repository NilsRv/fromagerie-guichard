import assert from "node:assert/strict";
import { launchBrowser } from "../tests/helpers/browser.mjs";
import { startTestServer } from "../tests/helpers/server.mjs";
for (const engine of ["chromium", "webkit"]) {
  const server = await startTestServer();
  const browser = await launchBrowser(engine);
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
    });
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
    await page.locator("#customer-name").focus();
    await page.locator('label[for="customer-email"]').click();
    assert.equal(
      await page.evaluate(() =>
        document.activeElement.matches("input, textarea, select"),
      ),
      false,
    );
    await page.locator("#customer-email").click();
    assert.equal(
      await page.evaluate(() => document.activeElement.id),
      "customer-email",
    );
    for (const id of ["customer-name", "customer-email", "customer-phone"]) {
      const input = page.locator(`#${id}`);
      await input.scrollIntoViewIfNeeded();
      const rect = await input.boundingBox();
      for (const [x, y] of [
        [rect.x - 3, rect.y + rect.height / 2],
        [rect.x + 30, rect.y + rect.height + 3],
      ]) {
        await input.focus();
        await page.mouse.click(x, y);
        assert.equal(
          await page.evaluate(() =>
            document.activeElement.matches("input, textarea, select"),
          ),
          false,
          `outside ${id}`,
        );
      }
    }
    const label = page.locator('label[for="customer-name"]');
    await label.scrollIntoViewIfNeeded();
    const bounds = await label.boundingBox();
    await page.mouse.move(bounds.x + 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x + 100, bounds.y + bounds.height / 2, {
      steps: 10,
    });
    await page.mouse.up();
    assert.ok(
      (await page.evaluate(() => window.getSelection().toString())).length > 0,
    );
    await page.mouse.click(
      bounds.x + bounds.width - 4,
      bounds.y + bounds.height / 2,
    );
    assert.equal(
      await page.evaluate(() => window.getSelection().toString()),
      "",
    );
    assert.equal(
      await page.locator(".checkout-slots legend").innerText(),
      "créneaux disponibles",
    );
    let submissions = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/orders") && request.method() === "POST")
        submissions++;
    });
    assert.equal(
      await page.locator("form.checkout").evaluate((form) => form.noValidate),
      true,
    );
    await page.locator("#customer-email").fill("nom@");
    await page.locator("#customer-phone").focus();
    await page.locator("#customer-email-error").waitFor();
    assert.equal(
      await page.locator("#customer-email").getAttribute("aria-invalid"),
      "true",
    );
    await page.locator("#customer-email").fill("nom@exemple.com");
    await page.waitForFunction(
      () => !document.querySelector("#customer-email-error"),
    );
    await page.locator('button[type="submit"]').click();
    await page.locator("#customer-name-error").waitFor();
    await page.waitForFunction(
      () => document.activeElement.id === "customer-name",
    );
    assert.ok((await page.locator(".checkout-field-error").count()) >= 5);
    assert.equal(submissions, 0);
    await page.locator("#customer-name").fill("Camille Test");
    await page.waitForFunction(
      () => !document.querySelector("#customer-name-error"),
    );
    const note = page.locator("#pickup-note");
    const initialHeight = await note.evaluate(
      (field) => field.getBoundingClientRect().height,
    );
    await note.fill(Array(12).fill("Une précision pour le retrait").join("\n"));
    assert.ok(
      (await note.evaluate((field) => field.getBoundingClientRect().height)) >
        initialHeight,
    );
    assert.equal(
      await note.evaluate((field) => field.scrollHeight <= field.clientHeight),
      true,
    );
    assert.equal(
      await note.evaluate((field) => getComputedStyle(field).resize),
      "none",
    );
    await note.fill("");
    assert.equal(
      await note.evaluate((field) => field.getBoundingClientRect().height),
      initialHeight,
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    console.log(
      `${engine}: inline errors, correction, focus and mobile layout passed`,
    );
  } finally {
    await browser.close();
    await server.close();
  }
}
