import serverless from "serverless-http";
import { createApiApp } from "../../server/app.ts";
import { runtimeConfig } from "../../server/config/environment.ts";
import { handleError } from "../../server/http/errors.ts";
import { createServices } from "../../server/services.ts";
import { serveNetlifyRequest } from "../../server/http/netlify.ts";

// Reuse the app and its connection pool on warm invocations. No HTTP listener,
// local file store or continuous e-mail worker is started in a Function.
let pending: Promise<serverless.Handler> | undefined;
export async function createHandler(config = runtimeConfig()) {
  if (!config.databaseURL)
    throw new Error("Netlify nécessite une base PostgreSQL dédiée.");
  if (config.email)
    throw new Error("La démo Netlify nécessite EMAIL_DELIVERY_MODE=disabled.");
  const services = await createServices(config);
  const app = createApiApp(services);
  app.use(handleError);
  return {
    invoke: serverless(app, { basePath: "/.netlify/functions/api" }),
    close: () => services.store.close(),
  };
}

const invoke: serverless.Handler = async (event, context) => {
  process.env.NODE_ENV = "production";
  try {
    pending ??= createHandler()
      .then(({ invoke }) => invoke)
      .catch((error: unknown) => {
        pending = undefined;
        throw error;
      });
    const invoke = await pending;
    return await invoke(event, context);
  } catch {
    console.error(
      "API Netlify indisponible : vérifier la configuration et PostgreSQL.",
    );
    return {
      statusCode: 503,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({ message: "Service momentanément indisponible." }),
    };
  }
};

// A default Request/Response export selects Netlify Functions API v2. This
// guarantees ESM output even on projects retaining the legacy v1 bundler flags.
export default async function api(request: Request, context: { ip?: string }) {
  return serveNetlifyRequest(request, context, invoke);
}
