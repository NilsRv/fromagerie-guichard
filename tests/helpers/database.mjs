import { migrate as applyMigrations } from "drizzle-orm/node-postgres/migrator";
import { assertDatabaseEnvironment } from "../../server/db/environment.ts";

// Refuse a bound demo/production database before migrations can change its schema.
export async function migrate(db, options) {
  await assertDatabaseEnvironment(db, "test", false);
  return applyMigrations(db, options);
}
