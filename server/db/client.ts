import { appEnvironment, databaseURL } from "../config/environment.ts";
import pg from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import * as schema from "./schema.ts";

export function createDatabase(connectionString: string) {
  if (appEnvironment() === "test")
    databaseURL({ ...process.env, DATABASE_URL: connectionString });
  if (!connectionString) throw new Error("DATABASE_URL est requis.");
  const pool = new pg.Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    application_name: "fromagerie",
  });
  // Register a listener so an idle connection failure cannot crash the process.
  pool.on("error", () =>
    console.error("Connexion PostgreSQL inactive interrompue."),
  );
  return { db: drizzle(pool, { schema }), close: () => pool.end() };
}
