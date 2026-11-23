import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import { RequestError } from "../storage/contracts.ts";
import { shopIdentity } from "../auth/access.ts";
export function registerBenefitsRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { benefits, database, shopAuth } = services;
  app.get("/api/admin/benefits", auth, async (_req, res, next) => {
    try {
      if (!benefits)
        throw new RequestError(
          400,
          "La gestion des avantages nécessite PostgreSQL.",
        );
      res.json(await benefits.list());
    } catch (error) {
      next(error);
    }
  });
  app.get(
    "/api/admin/benefits/:kind/:id/history",
    auth,
    async (req, res, next) => {
      try {
        if (!benefits)
          throw new RequestError(
            400,
            "La gestion des avantages nécessite PostgreSQL.",
          );
        res.json(await benefits.history(req.params.id, req.params.kind));
      } catch (error) {
        next(error);
      }
    },
  );
  app.post("/api/admin/benefits/:action", auth, async (req, res, next) => {
    try {
      if (!benefits || !shopAuth || !database)
        throw new RequestError(
          400,
          "La gestion des avantages nécessite PostgreSQL.",
        );
      const identity = await shopIdentity(shopAuth, database.db, req.headers);
      if (!identity?.ready)
        throw new RequestError(401, "Reconnectez-vous à la boutique.");
      res.json(await benefits.mutate(req.params.action, req.body, identity.id));
    } catch (error) {
      next(error);
    }
  });
}
