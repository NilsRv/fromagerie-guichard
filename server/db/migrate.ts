import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "./client.ts";

const connection = createDatabase(process.env.DATABASE_URL ?? "");
try {
  await migrate(connection.db, {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
  console.log("Migrations PostgreSQL appliquées.");
} finally {
  await connection.close();
}
