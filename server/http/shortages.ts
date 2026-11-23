import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import type { ApiRequest } from "./types.ts";
import { RequestError, requestId } from "../storage/contracts.ts";
import { shopIdentity } from "../auth/access.ts";
import { isRecord } from "../../shared/domain/types.ts";
export function registerShortagesRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { shortages, database, shopAuth } = services;
  // Personal action tokens are sent in bodies, never in request URLs or logs.
  const actionRates = new Map<string, { count: number; until: number }>();
  const actionLimit: RequestHandler = (req, res, next) => {
    const now = Date.now();
    for (const [key, value] of actionRates)
      if (value.until <= now) actionRates.delete(key);
    const key = req.ip ?? "unknown";
    const entry = actionRates.get(key) ?? { count: 0, until: now + 60_000 };
    if (
      entry.count >= 30 ||
      (!actionRates.has(key) && actionRates.size >= 1000)
    )
      return res
        .status(429)
        .json({ message: "Trop de tentatives. Réessayez dans une minute." });
    entry.count++;
    actionRates.set(key, entry);
    next();
  };
  app.post(
    "/api/shortages/access",
    actionLimit,
    async (req: ApiRequest, res, next) => {
      try {
        if (!shortages)
          throw new RequestError(503, "Ce service nécessite PostgreSQL.");
        const body = isRecord(req.body) ? req.body : {};
        res.json(await shortages.access(body.token));
      } catch (error) {
        next(error);
      }
    },
  );
  app.post(
    "/api/shortages/choose",
    actionLimit,
    async (req: ApiRequest, res, next) => {
      try {
        if (!shortages)
          throw new RequestError(503, "Ce service nécessite PostgreSQL.");
        const body = isRecord(req.body) ? req.body : {};
        res.json(await shortages.access(body.token, body));
      } catch (error) {
        next(error);
      }
    },
  );
  app.get("/api/admin/orders/:id/shortages", auth, async (req, res, next) => {
    try {
      if (!shortages || !requestId({ requestId: req.params.id }))
        throw new RequestError(400, "Commande invalide.");
      res.json(await shortages.list(req.params.id));
    } catch (error) {
      next(error);
    }
  });
  app.post(
    "/api/admin/orders/:id/shortages",
    auth,
    async (req: ApiRequest, res, next) => {
      try {
        if (
          !shortages ||
          !database ||
          !shopAuth ||
          !requestId({ requestId: req.params.id })
        )
          throw new RequestError(400, "Commande invalide.");
        const identity = await shopIdentity(shopAuth, database.db, req.headers);
        if (!identity?.ready)
          throw new RequestError(401, "Reconnectez-vous à la boutique.");
        res.json(await shortages.report(req.params.id, req.body, identity.id));
      } catch (error) {
        next(error);
      }
    },
  );
  app.post(
    "/api/admin/orders/:id/shortages/:caseId/renew",
    auth,
    async (req, res, next) => {
      try {
        if (
          !shortages ||
          !database ||
          !shopAuth ||
          !requestId({ requestId: req.params.id }) ||
          !requestId({ requestId: req.params.caseId })
        )
          throw new RequestError(400, "Dossier invalide.");
        const identity = await shopIdentity(shopAuth, database.db, req.headers);
        if (!identity?.ready)
          throw new RequestError(401, "Reconnectez-vous à la boutique.");
        res.json(
          await shortages.renew(req.params.id, req.params.caseId, identity.id),
        );
      } catch (error) {
        next(error);
      }
    },
  );
}
