import { createApiApp } from "./app.ts";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runtimeConfig } from "./config/environment.ts";
import { createServices } from "./services.ts";
import { registerFrontend, registerRedirects } from "./http/frontend.ts";
import { handleError } from "./http/errors.ts";

// Validate every environment rule before opening a DB connection or starting a worker.
const config = runtimeConfig(process.env, process.argv.includes("--dev"));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const services = await createServices(config);
const app = createApiApp(services);
registerRedirects(app);
await registerFrontend(app, root, services);
app.use(handleError);
const server = app.listen(config.port, config.host, () => {
  const address = server.address();
  if (address && typeof address !== "string")
    console.log(
      `Fromagerie Guichard [${config.environment}] → http://localhost:${address.port}\nGestion : /gestion (${services.shopAuth ? "compte boutique et double authentification" : "clé privée de développement"})`,
    );
});
server.on("error", async (error) => {
  console.error(error.message);
  await services.emailProcessor?.stop();
  await services.store.close();
  process.exit(1);
});
let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const timeout = setTimeout(() => process.exit(1), 20000);
  timeout.unref();
  server.close(async () => {
    try {
      await services.emailProcessor?.stop();
      await services.store.close();
    } finally {
      clearTimeout(timeout);
      process.exit(0);
    }
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
