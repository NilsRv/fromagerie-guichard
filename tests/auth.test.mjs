import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { eq } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { user, session, twoFactor } from "../server/auth/schema.ts";
import { provisionShopUser } from "../server/auth/provision.ts";
import { createShopAuth } from "../server/auth/config.ts";
import { startTestServer } from "./helpers/server.mjs";
import { authBrowser, totp } from "./helpers/auth.mjs";

test("accès boutique : inscription fermée, double facteur obligatoire et révocation immédiate", async () => {
  assert.ok(process.env.TEST_DATABASE_URL);
  const connection = createDatabase(process.env.TEST_DATABASE_URL);
  let server;
  try {
    await migrate(connection.db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    server = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
    });
    const email = `${randomUUID()}@example.test`,
      password = `${randomUUID()}Safe!`;
    const id = await provisionShopUser(connection.db, {
      name: "Boutique test",
      email,
      password,
    });
    const client = authBrowser(server.base);
    const admin = (headers) =>
      fetch(server.base + "/api/admin/orders", { headers });
    assert.equal(
      (await admin({ Authorization: "Bearer invalid" })).status,
      401,
    );
    assert.notEqual(
      (
        await client.post("sign-up/email", {
          email: `public-${email}`,
          name: "Public",
          password,
        })
      ).response.status,
      200,
    );
    const signIn = await client.post("sign-in/email", { email, password });
    assert.equal(signIn.response.status, 200);
    assert.ok(
      signIn.response.headers
        .getSetCookie()
        .some(
          (cookie) => /HttpOnly/i.test(cookie) && /SameSite=Lax/i.test(cookie),
        ),
    );
    const passwordOnlyCookies = client.headers();
    const other = authBrowser(server.base);
    assert.equal(
      (
        await other.post("sign-in/email", {
          email,
          password,
          shopVerified: true,
        })
      ).response.status,
      200,
    );
    const oldSession = other.headers();
    assert.equal((await admin(passwordOnlyCookies)).status, 403);
    const setup = await client.post("two-factor/enable", { password });
    assert.equal(setup.response.status, 200);
    assert.ok(setup.data.backupCodes.length >= 8);
    assert.ok(setup.data.totpURI.startsWith("otpauth://"));
    assert.equal((await admin(client.headers())).status, 403);
    const validCode = await totp(setup.data.totpURI);
    const wrongCode = validCode === "000000" ? "000001" : "000000";
    assert.notEqual(
      (await client.post("two-factor/verify-totp", { code: wrongCode }))
        .response.status,
      200,
    );
    assert.equal((await admin(client.headers())).status, 403);
    assert.equal(
      (await client.post("two-factor/verify-totp", { code: validCode }))
        .response.status,
      200,
    );
    assert.equal((await admin(client.headers())).status, 200);
    assert.notEqual((await admin(passwordOnlyCookies)).status, 200);
    assert.equal((await admin(oldSession)).status, 403);
    assert.equal(
      (await other.post("two-factor/enable", { password })).response.status,
      403,
    );
    for (const endpoint of [
      "two-factor/get-totp-uri",
      "two-factor/generate-backup-codes",
      "two-factor/disable",
    ]) {
      assert.equal(
        (await other.post(endpoint, { password })).response.status,
        404,
      );
    }
    const [storedFactor] = await connection.db
      .select()
      .from(twoFactor)
      .where(eq(twoFactor.userId, id));
    assert.equal(
      storedFactor.secret.includes(
        new URL(setup.data.totpURI).searchParams.get("secret"),
      ),
      false,
    );
    assert.equal(
      setup.data.backupCodes.some((value) =>
        storedFactor.backupCodes.includes(value),
      ),
      false,
    );
    const goodCookies = client.headers();
    await client.post("sign-out");
    assert.equal((await admin(goodCookies)).status, 401);

    const repeat = await client.post("sign-in/email", { email, password });
    assert.equal(repeat.data.twoFactorRedirect, true);
    assert.equal((await admin(client.headers())).status, 401);
    assert.equal(
      (
        await client.post("two-factor/verify-backup-code", {
          code: setup.data.backupCodes[0],
        })
      ).response.status,
      200,
    );
    assert.equal((await admin(client.headers())).status, 200);
    assert.notEqual(
      (
        await client.post("two-factor/verify-backup-code", {
          code: setup.data.backupCodes[0],
        })
      ).response.status,
      200,
    );
    await connection.db
      .update(user)
      .set({ shopAccess: false })
      .where(eq(user.id, id));
    assert.equal((await admin(client.headers())).status, 401);
    await client.post("update-user", { shopAccess: true, shopVerified: true });
    assert.equal((await admin(client.headers())).status, 401);
    await connection.db
      .update(user)
      .set({ shopAccess: true })
      .where(eq(user.id, id));
    assert.equal((await admin(client.headers())).status, 200);
    const previous = client.headers();
    await provisionShopUser(
      connection.db,
      { name: "Boutique test", email, password: password + "New" },
      true,
    );
    assert.equal((await admin(previous)).status, 401);
    assert.equal(
      (await connection.db.select().from(session).where(eq(session.userId, id)))
        .length,
      0,
    );
    assert.equal(
      (await connection.db.select().from(user).where(eq(user.id, id)))[0]
        .twoFactorEnabled,
      true,
    );
    const malicious = await fetch(server.base + "/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://example.evil",
      },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(malicious.status, 403);
  } finally {
    await server?.close();
    await connection.close();
  }
});

test("récupération : jeton unique, e-mail générique, sessions révoquées et second facteur conservé", async () => {
  const connection = createDatabase(process.env.TEST_DATABASE_URL);
  const previousSecret = process.env.BETTER_AUTH_SECRET,
    previousURL = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_SECRET = randomUUID() + randomUUID();
  process.env.BETTER_AUTH_URL = "http://localhost:5173";
  const email = `${randomUUID()}@example.test`,
    password = randomUUID() + "Safe!";
  const messages = [];
  try {
    const id = await provisionShopUser(connection.db, {
      name: "Boutique test",
      email,
      password,
    });
    await connection.db
      .update(user)
      .set({ twoFactorEnabled: true })
      .where(eq(user.id, id));
    await connection.db.insert(session).values({
      id: randomUUID(),
      userId: id,
      token: randomUUID(),
      shopVerified: true,
      expiresAt: new Date(Date.now() + 3600000),
    });
    const auth = createShopAuth(connection.db, async (message) => {
      messages.push(message);
    });
    const result = await auth.api.requestPasswordReset({
      body: { email, redirectTo: "http://localhost:5173/gestion" },
    });
    const unknown = await auth.api.requestPasswordReset({
      body: {
        email: `unknown-${email}`,
        redirectTo: "http://localhost:5173/gestion",
      },
    });
    assert.deepEqual(result, unknown);
    assert.equal(messages.length, 1);
    const token = new URL(messages[0].url).pathname.split("/").at(-1);
    const next = randomUUID() + "Safe!";
    await auth.api.resetPassword({ body: { token, newPassword: next } });
    await assert.rejects(
      auth.api.resetPassword({ body: { token, newPassword: next } }),
    );
    assert.equal(
      (await connection.db.select().from(session).where(eq(session.userId, id)))
        .length,
      0,
    );
    assert.equal(
      (await connection.db.select().from(user).where(eq(user.id, id)))[0]
        .twoFactorEnabled,
      true,
    );
    // No public creation endpoint is enabled, including the server-configured instance.
    await assert.rejects(
      auth.api.signUpEmail({
        body: { email: `other-${email}`, password, name: "Other" },
      }),
    );
  } finally {
    if (previousSecret === undefined) delete process.env.BETTER_AUTH_SECRET;
    else process.env.BETTER_AUTH_SECRET = previousSecret;
    if (previousURL === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previousURL;
    await connection.close();
  }
});
