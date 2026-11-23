import { appEnvironment, databaseURL } from "../config/environment.ts";
import { assertDatabaseEnvironment } from "../db/environment.ts";
import { createDatabase } from "../db/client.ts";
import { ensureCatalog } from "./store.ts";
const connection = createDatabase(databaseURL());
try {
  await assertDatabaseEnvironment(connection.db, appEnvironment());
  await ensureCatalog(connection.db, true);
  console.log(
    "Catalogue initialisé ; les données déjà présentes sont conservées. Vérifiez les tarifs avant publication.",
  );
} finally {
  await connection.close();
}
