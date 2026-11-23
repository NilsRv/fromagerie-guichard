import { appEnvironment, databaseURL } from "../config/environment.ts";
import {
  assertDatabaseEnvironment,
  bindDatabaseEnvironment,
} from "./environment.ts";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDatabase } from "./client.ts";

const connection = createDatabase(databaseURL());
try {
  await assertDatabaseEnvironment(connection.db, appEnvironment(), false);
  await migrate(connection.db, {
    migrationsFolder: fileURLToPath(new URL("./migrations", import.meta.url)),
  });
  if (["development", "test"].includes(appEnvironment()))
    await bindDatabaseEnvironment(connection.db, appEnvironment());
  console.log("Migrations PostgreSQL appliquées.");
} finally {
  await connection.close();
}
