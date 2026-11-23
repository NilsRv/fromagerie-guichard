import { loadEnvironment } from "./environment.ts";
const mode =
  process.argv.find((arg) => arg.startsWith("--environment="))?.split("=")[1] ||
  process.env.APP_ENV ||
  "development";
loadEnvironment(mode);
switch (process.argv[2]) {
  case "migrate":
    await import("../server/db/migrate.ts");
    break;
  case "bind":
    await import("../server/db/bind.ts");
    break;
  case "seed-catalog":
    await import("../server/catalog/seed.ts");
    break;
  case "seed-demo":
    await import("../server/db/seed-demo.ts");
    break;
  case "account":
    await import("../server/auth/manage.ts");
    break;
  case "password":
    process.argv.push("--reset-password");
    await import("../server/auth/manage.ts");
    break;
  case "orders":
    await import("../server/orders.ts");
    break;
  default:
    throw new Error("Commande de gestion inconnue.");
}
