import { appEnvironment, databaseURL } from "../config/environment.ts";
import { assertDatabaseEnvironment } from "../db/environment.ts";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { createDatabase } from "../db/client.ts";
import { provisionShopUser } from "./provision.ts";

if (!process.stdin.isTTY)
  throw new Error("Lancez cette commande dans un terminal interactif.");
let hidden = false;
const output = new Writable({
  write(chunk, _encoding, callback) {
    if (!hidden) process.stdout.write(chunk);
    callback();
  },
});
const prompt = createInterface({
  input: process.stdin,
  output,
  terminal: true,
});
let connection;
try {
  const email = await prompt.question("E-mail du compte boutique : ");
  const name = await prompt.question("Nom : ");
  process.stdout.write(
    "Mot de passe (saisie masquée, 12 caractères minimum) : ",
  );
  hidden = true;
  const password = await prompt.question("");
  hidden = false;
  process.stdout.write("\nConfirmer le mot de passe : ");
  hidden = true;
  const confirmation = await prompt.question("");
  hidden = false;
  process.stdout.write("\n");
  if (password !== confirmation)
    throw new Error("Les mots de passe ne correspondent pas.");
  connection = createDatabase(databaseURL());
  await assertDatabaseEnvironment(connection.db, appEnvironment());
  await provisionShopUser(
    connection.db,
    { email, name, password },
    process.argv.includes("--reset-password"),
  );
  console.log(
    "Compte boutique enregistré. La double authentification reste obligatoire.",
  );
} finally {
  hidden = false;
  prompt.close();
  output.end();
  await connection?.close();
}
