import express from "express";
import type { Express } from "express";
import type { Services } from "../services.ts";
import { adminGuard } from "../auth/middleware.ts";
import { registerAuthRoutes } from "./auth.ts";
import { registerOrdersRoutes } from "./orders.ts";
import { registerCatalogRoutes } from "./catalog.ts";
import { registerBenefitsRoutes } from "./benefits.ts";
import { registerEmailsRoutes } from "./emails.ts";
import { registerPickupRoutes } from "./pickup.ts";
import { registerShortagesRoutes } from "./shortages.ts";
export function registerApi(app: Express, services: Services) {
  const guard = adminGuard(services);
  app.use("/api", (req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    if (req.method !== "GET" && req.headers.origin) {
      try {
        if (new URL(req.headers.origin).host !== req.headers.host)
          return res.status(403).json({ message: "Origine non autorisée." });
      } catch {
        return res.status(403).json({ message: "Origine invalide." });
      }
    }
    next();
  });
  registerAuthRoutes(app, services, guard);
  app.use("/api", express.json({ limit: "80kb" }));
  app.get("/api/runtime", (_req, res) =>
    res.json({
      environment: services.config.environment,
      checkoutEnabled: services.config.paymentMode === "simulation",
    }),
  );
  registerOrdersRoutes(app, services, guard);
  registerCatalogRoutes(app, services, guard);
  registerBenefitsRoutes(app, services, guard);
  registerEmailsRoutes(app, services, guard);
  registerPickupRoutes(app, services, guard);
  registerShortagesRoutes(app, services, guard);
  app.use("/api", (_req, res) =>
    res.status(404).json({ message: "Ressource introuvable." }),
  );
}
