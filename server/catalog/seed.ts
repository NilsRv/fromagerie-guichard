import { createDatabase } from "../db/client.ts";
import { ensureCatalog } from "./store.ts";
const connection = createDatabase(process.env.DATABASE_URL ?? "");
try {
  await ensureCatalog(connection.db, true);
  console.log(
    "Catalogue initialisé ; les données déjà présentes sont conservées. Vérifiez les tarifs avant publication.",
  );
} finally {
  await connection.close();
}
