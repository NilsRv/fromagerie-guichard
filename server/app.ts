import express from "express";
import type { Services } from "./services.ts";
import { registerApi } from "./http/api.ts";

/** Shared HTTP setup for the Node server and the Netlify API function. */
export function createApiApp(services: Services) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", services.config.proxyHops);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    next();
  });
  registerApi(app, services);
  return app;
}
