import { sql } from "drizzle-orm";
import type { createDatabase } from "./client.ts";
import { appEnvironment, type AppEnvironment } from "../config/environment.ts";
type Database = ReturnType<typeof createDatabase>["db"];

// This check also works before the first migration and never changes the schema.
export async function assertDatabaseEnvironment(
  db: Database,
  mode = appEnvironment(),
  requireBinding = true,
) {
  const result = await db.execute(
    sql`SELECT to_regclass('public.application_environment') AS name`,
  );
  if (!result.rows[0]?.name) {
    if (requireBinding)
      throw new Error("Appliquez les migrations avant d’ouvrir cette base.");
    return;
  }
  const rows = await db.execute(
    sql`SELECT environment FROM application_environment WHERE id = 1`,
  );
  const bound = rows.rows[0]?.environment;
  if (bound && bound !== mode)
    throw new Error(
      `Cette base appartient à ${bound}, pas à ${mode}. Utilisez une base distincte.`,
    );
  if (!bound && requireBinding)
    throw new Error(
      "Affectez cette base avec npm run db:bind avant de démarrer.",
    );
}
export async function bindDatabaseEnvironment(
  db: Database,
  mode: AppEnvironment,
  explicit = false,
) {
  if (!explicit && mode !== "development" && mode !== "test")
    return assertDatabaseEnvironment(db, mode);
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended('application/environment',0))`,
    );
    const rows = await tx.execute(
      sql`SELECT environment FROM application_environment WHERE id = 1`,
    );
    const bound = rows.rows[0]?.environment;
    if (bound && bound !== mode)
      throw new Error(
        `Cette base appartient à ${bound}, pas à ${mode}. Utilisez une base distincte.`,
      );
    if (bound) return;
    // Never relabel historical demo orders as production orders.
    if (mode === "production") {
      const rows = await tx.execute(
        sql`SELECT 1 FROM orders WHERE payment->>'mode' = 'simulation' LIMIT 1`,
      );
      if (rows.rowCount)
        throw new Error(
          "Cette base contient des commandes simulées et ne peut pas devenir une base de production.",
        );
    }
    await tx.execute(
      sql`INSERT INTO application_environment (id, environment) VALUES (1, ${mode})`,
    );
  });
}
