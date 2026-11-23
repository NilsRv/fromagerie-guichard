import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { mkdir } from "node:fs/promises";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "../server/db/client.ts";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";
import { launchBrowser } from "./helpers/browser.mjs";
import { dateOffset, PICKUP_MAX_DAYS } from "../src/domain/pickup.ts";
import { demoCheckout } from "./fixtures/checkout.js";
assert.ok(
  process.env.TEST_DATABASE_URL,
  "TEST_DATABASE_URL doit désigner une base jetable.",
);
const connection = createDatabase(process.env.TEST_DATABASE_URL);
let server, browser;
try {
  await migrate(connection.db, {
    migrationsFolder: fileURLToPath(
      new URL("../server/db/migrations", import.meta.url),
    ),
  });
  server = await startTestServer({
    databaseUrl: process.env.TEST_DATABASE_URL,
  });
  await mkdir(".playwright", { recursive: true });
  for (const engine of ["chromium", "webkit"]) {
    const identity = await loginShop(server.base, connection.db);
    browser = await launchBrowser(engine);
    const context = await browser.newContext({
      viewport: { width: engine === "chromium" ? 1440 : 390, height: 1000 },
    });
    await context.addCookies(
      identity
        .headers()
        .Cookie.split("; ")
        .map((pair) => {
          const at = pair.indexOf("=");
          return {
            name: pair.slice(0, at),
            value: pair.slice(at + 1),
            url: server.base,
          };
        }),
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const [day] = await (
      await page.request.get(server.base + "/api/pickup/availability")
    ).json();
    const slot = day.slots[0];
    const period = slot === "Matin" ? "morning" : "afternoon";
    const requestId = randomUUID();
    const orderBody = {
      ...demoCheckout,
      requestId,
      name: "Client créneau",
      phone: "0612345678",
      email: "test@example.test",
      date: day.date,
      slot,
      note: "",
      consent: true,
      items: [{ id: "plateau", option: "4/5 personnes", quantity: 1 }],
    };
    const order = await page.request.post(server.base + "/api/orders", {
      data: orderBody,
    });
    assert.equal(order.status(), 201);
    await page.goto(server.base + "/gestion");
    await page.getByRole("button", { name: "créneaux", exact: true }).click();
    await page
      .getByRole("button", { name: "Actualiser les créneaux", exact: true })
      .waitFor();
    const root = page.locator(".admin-pickup");
    for (
      let step = 0;
      step < 4 && !(await root.locator(`[data-date="${day.date}"]`).count());
      step++
    )
      await root.getByRole("button", { name: "Semaine suivante" }).click();
    await root.locator(`[data-date="${day.date}"]`).click();
    const card = root.locator(`[data-period="${period}"]`);
    await card.locator(".admin-pickup-action").waitFor();
    assert.match(await card.textContent(), /commande.*enregistrée/);
    await root
      .getByRole("textbox", { name: "motif interne facultatif" })
      .fill("Préparation boutique");
    await card.locator(".admin-pickup-action").click();
    await root.getByRole("status").waitFor();
    assert.equal(await card.getAttribute("data-closed"), "true");
    const publicDays = await (
      await page.request.get(server.base + "/api/pickup/availability")
    ).json();
    assert.equal(
      publicDays.some(
        (value) => value.date === day.date && value.slots.includes(slot),
      ),
      false,
    );
    assert.equal(
      JSON.stringify(publicDays).includes("Préparation boutique"),
      false,
    );
    const orders = await (
      await page.request.get(server.base + "/api/admin/orders")
    ).json();
    assert.equal(
      orders.find((value) => value.requestId === requestId).status,
      "Confirmée",
    );
    await page.screenshot({
      path: `.playwright/closures-${engine}.png`,
      fullPage: true,
    });
    await page.reload();
    await page.getByRole("button", { name: "créneaux", exact: true }).click();
    for (
      let step = 0;
      step < 4 && !(await root.locator(`[data-date="${day.date}"]`).count());
      step++
    )
      await root.getByRole("button", { name: "Semaine suivante" }).click();
    await root.locator(`[data-date="${day.date}"]`).click();
    await page.waitForFunction(
      (period) =>
        document
          .querySelector(`[data-period="${period}"]`)
          ?.getAttribute("data-closed") === "true",
      period,
    );
    assert.match(await card.textContent(), /Préparation boutique/);
    await card.locator(".admin-pickup-action").click();
    await page.waitForFunction(
      (period) =>
        document
          .querySelector(`[data-period="${period}"]`)
          ?.getAttribute("data-closed") === "false",
      period,
    );
    assert.equal(
      (
        await (
          await page.request.get(server.base + "/api/pickup/availability")
        ).json()
      ).some((value) => value.date === day.date && value.slots.includes(slot)),
      true,
    );
    // A failed mutation never paints a success state and requires a fresh read.
    await page.route("**/api/admin/pickup/closures", (route) =>
      route.request().method() === "PUT"
        ? route.fulfill({
            status: 503,
            contentType: "application/json",
            body: "{}",
          })
        : route.continue(),
    );
    await card.locator(".admin-pickup-action").click();
    await root.getByRole("alert").waitFor();
    assert.equal(await card.getAttribute("data-closed"), "false");
    assert.equal(await card.locator(".admin-pickup-action").isDisabled(), true);
    await page.unroute("**/api/admin/pickup/closures");
    const previousCount = parseInt(
      await card.locator(".admin-pickup-count").textContent(),
      10,
    );
    const extraOrder = await page.request.post(server.base + "/api/orders", {
      data: {
        ...orderBody,
        requestId: randomUUID(),
      },
    });
    assert.equal(extraOrder.status(), 201);
    await root
      .getByRole("button", { name: "Actualiser les créneaux", exact: true })
      .click();
    await page.waitForFunction(
      (period) =>
        !document.querySelector(
          `[data-period="${period}"] .admin-pickup-action`,
        )?.disabled,
      period,
    );
    await page.waitForFunction(
      ({ period, count }) =>
        document
          .querySelector(`[data-period="${period}"] .admin-pickup-count`)
          ?.textContent.startsWith(`${count} `),
      { period, count: previousCount + 1 },
    );
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    // Server bounds are enforced independently from the calendar.
    for (const date of [dateOffset(-1), dateOffset(PICKUP_MAX_DAYS + 7)]) {
      const result = await page.request.put(
        server.base + "/api/admin/pickup/closures",
        { data: { date, period, closed: true } },
      );
      assert.equal(result.status(), 400);
    }
    assert.deepEqual(errors, []);
    console.log(
      `PASS ${engine}: fermeture, réouverture, motif privé, commandes préservées, rechargement, échec réseau, bornes serveur et absence de débordement.`,
    );
    await browser.close();
    browser = undefined;
  }
} finally {
  await browser?.close();
  await server?.close();
  await connection.close();
}
