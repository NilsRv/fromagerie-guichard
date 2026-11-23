import assert from "node:assert/strict";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers/database.mjs";
import { sql } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import {
  assertDatabaseEnvironment,
  bindDatabaseEnvironment,
} from "../server/db/environment.ts";
import { ensureCatalog } from "../server/catalog/store.ts";
import { startTestServer } from "./helpers/server.mjs";

test("Isolation des bases : affectation immuable et production consultable sans commande simulée", async () => {
  assert.ok(process.env.TEST_DATABASE_URL, "Base jetable vierge requise.");
  const connection = createDatabase(process.env.TEST_DATABASE_URL),
    { db } = connection;
  let server;
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    await assert.rejects(assertDatabaseEnvironment(db, "demo"), /db:bind/);
    const rollback = new Error("Rollback de l’affectation de contrôle");
    await assert.rejects(
      db.transaction(async (tx) => {
        await bindDatabaseEnvironment(tx, "development", true);
        await bindDatabaseEnvironment(tx, "development", true);
        await assertDatabaseEnvironment(tx, "development");
        await assert.rejects(
          assertDatabaseEnvironment(tx, "production"),
          /base appartient à development/,
        );
        await assert.rejects(
          bindDatabaseEnvironment(tx, "demo", true),
          /base appartient à development/,
        );
        await assert.rejects(
          tx.transaction((inner) =>
            inner.execute(
              sql`UPDATE application_environment SET environment = 'production'`,
            ),
          ),
          /Failed query/,
        );
        throw rollback;
      }),
      (e) => e === rollback,
    );
    await bindDatabaseEnvironment(db, "production", true);
    await ensureCatalog(db, true);
    await assert.rejects(
      migrate(db, {
        migrationsFolder: fileURLToPath(
          new URL("../server/db/migrations", import.meta.url),
        ),
      }),
      /base appartient à production/,
    );
    await assert.rejects(
      bindDatabaseEnvironment(db, "test", true),
      /base appartient à production/,
    );
    server = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
      appEnvironment: "production",
    });
    const runtime = await (await fetch(server.base + "/api/runtime")).json();
    assert.deepEqual(runtime, {
      environment: "production",
      checkoutEnabled: false,
    });
    const submitted = await fetch(server.base + "/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payment: { method: "card", mode: "simulation" } }),
    });
    assert.equal(submitted.status, 503);
    assert.match((await submitted.json()).message, /indisponible/);
    const rows = await db.execute(
      sql`SELECT count(*)::int AS count FROM orders`,
    );
    assert.equal(rows.rows[0].count, 0);
    assert.equal((await fetch(server.base + "/api/catalog")).status, 200);
    assert.equal((await fetch(server.base + "/gestion")).status, 200);
  } finally {
    await server?.close();
    await connection.close();
  }
});
