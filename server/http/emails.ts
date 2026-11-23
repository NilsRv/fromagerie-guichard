import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import { RequestError, requestId } from "../storage/contracts.ts";
export function registerEmailsRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { emailQueue } = services;
  app.get("/api/admin/emails", auth, async (_req, res, next) => {
    try {
      if (!emailQueue)
        return res
          .status(404)
          .json({ message: "Notifications disponibles avec PostgreSQL." });
      res.json(await emailQueue.list());
    } catch (error) {
      next(error);
    }
  });
  app.post("/api/admin/emails/:id/retry", auth, async (req, res, next) => {
    try {
      if (!emailQueue || !requestId({ requestId: req.params.id }))
        throw new RequestError(400, "Envoi invalide.");
      if (!(await emailQueue.retry(req.params.id)))
        throw new RequestError(
          409,
          "Cet envoi ne peut pas être relancé. Vérifiez son état dans Brevo.",
        );
      res.json({ queued: true });
    } catch (error) {
      next(error);
    }
  });
}
