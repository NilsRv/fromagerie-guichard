import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes, randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { createDatabase } from "../server/db/client.ts";
import { runtimeConfig } from "../server/config/environment.ts";
import { serveNetlifyRequest } from "../server/http/netlify.ts";
import { createHandler } from "../netlify/functions/api.mts";
import { migrate } from "./helpers/database.mjs";
import { provisionShopUser } from "../server/auth/provision.ts";
import { totp } from "./helpers/auth.mjs";
import { demoCheckout } from "./fixtures/checkout.js";

test("Netlify: API réécrite, commande persistée, reprise et gestion privée", async () => {
  assert.ok(
    process.env.TEST_DATABASE_URL,
    "Base jetable TEST_DATABASE_URL requise.",
  );
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
  process.env.BETTER_AUTH_URL = "http://localhost:5173";
  process.env.BETTER_AUTH_SECRET = randomBytes(32).toString("hex");
  process.env.PRIVATE_DATA_SECRET = randomBytes(32).toString("hex");
  const db = createDatabase(process.env.DATABASE_URL);
  let api;
  try {
    await migrate(db.db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    api = await createHandler(runtimeConfig());
    const request = async (path, method = "GET", body, headers = {}) => {
      const response = await serveNetlifyRequest(
        new Request(`http://localhost:5173${path}`, {
          method,
          headers: { "content-type": "application/json", ...headers },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
        { ip: "127.0.0.1" },
        api.invoke,
      );
      const text = await response.text();
      return {
        statusCode: response.status,
        headers: Object.fromEntries(response.headers),
        multiValueHeaders: { "set-cookie": response.headers.getSetCookie() },
        body: text,
        json: JSON.parse(text),
      };
    };
    assert.equal((await request("/api/runtime")).json.checkoutEnabled, true);
    const runtime = await request("/.netlify/functions/api/api/runtime");
    assert.equal(runtime.statusCode, 200);
    assert.equal(runtime.headers["cache-control"], "no-store");
    assert.equal((await request("/api/catalog")).statusCode, 200);
    assert.equal((await request("/api/admin/session")).json.mode, "account");
    assert.equal((await request("/api/admin/orders")).statusCode, 401);
    assert.equal((await request("/api/unknown")).statusCode, 404);
    const email = `netlify-${randomUUID()}@example.test`;
    const password = randomUUID() + "Safe!";
    await provisionShopUser(db.db, { email, password, name: "Netlify Test" });
    const cookies = new Map();
    const auth = async (endpoint, body) => {
      const result = await request(
        "/.netlify/functions/api/api/auth/" + endpoint,
        "POST",
        body,
        {
          origin: process.env.BETTER_AUTH_URL,
          cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        },
      );
      const setCookies = result.multiValueHeaders?.["set-cookie"] ?? [];
      for (const value of setCookies) {
        const [pair] = value.split(";");
        const at = pair.indexOf("=");
        if (pair.slice(at + 1))
          cookies.set(pair.slice(0, at), pair.slice(at + 1));
        else cookies.delete(pair.slice(0, at));
      }
      return result;
    };
    assert.equal(
      (await auth("sign-in/email", { email, password })).statusCode,
      200,
    );
    const setup = await auth("two-factor/enable", { password });
    assert.equal(setup.statusCode, 200, setup.body);
    assert.equal(
      (
        await auth("two-factor/verify-totp", {
          code: await totp(setup.json.totpURI),
        })
      ).statusCode,
      200,
    );
    assert.equal(
      (
        await request("/api/admin/orders", "GET", undefined, {
          cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
        })
      ).statusCode,
      200,
    );
    const availability = (await request("/api/pickup/availability")).json;
    assert.ok(availability[0]?.slots.length);
    const order = {
      ...demoCheckout,
      requestId: randomUUID(),
      name: "Démo Netlify Test",
      email: "netlify@example.test",
      phone: "0600000000",
      date: availability[0].date,
      slot: availability[0].slots[0],
      consent: true,
      note: "",
      items: [
        {
          id: "plateau",
          option: "4/5 personnes",
          quantity: 1,
          customization: { occasion: "fin-de-repas", extras: [], comment: "" },
        },
      ],
    };
    const created = await request(
      "/.netlify/functions/api/api/orders",
      "POST",
      order,
    );
    assert.equal(created.statusCode, 201, created.body);
    const retry = await request("/api/orders", "POST", order);
    assert.equal(retry.statusCode, 200);
    assert.equal(retry.json.reference, created.json.reference);
    assert.equal(
      (
        await request("/api/orders", "POST", order, {
          origin: "https://other.example",
        })
      ).statusCode,
      403,
    );
  } finally {
    await api?.close();
    await db.close();
  }
});
