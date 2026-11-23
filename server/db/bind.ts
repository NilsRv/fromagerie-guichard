import { appEnvironment, databaseURL } from "../config/environment.ts";
import { createDatabase } from "./client.ts";
import { bindDatabaseEnvironment } from "./environment.ts";
const mode = appEnvironment();
const connection = createDatabase(databaseURL());
try {
  await bindDatabaseEnvironment(connection.db, mode, true);
  console.log(
    `Base affectée à ${mode}. Une base déjà affectée ne peut pas changer d’environnement.`,
  );
} finally {
  await connection.close();
}
