import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import type { ApiRequest } from "./types.ts";
import { RequestError, requestId } from "../storage/contracts.ts";
import { isRecord, orderStatuses } from "../../shared/domain/types.ts";
import type {
  OrderConfirmation,
  OrderStatus,
} from "../../shared/domain/types.ts";
export function registerOrdersRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { config, store } = services;
  const requests = new Map<string | undefined, number[]>();
  app.post("/api/discounts/quote", async (req: ApiRequest, res, next) => {
    try {
      const body = isRecord(req.body) ? req.body : {};
      const quote = await store.quote(
        body.code,
        body.items,
        body.catalogRevision,
      );
      if (!quote.ok) return res.status(400).json({ message: quote.message });
      res.json(quote.value);
    } catch (error) {
      next(error);
    }
  });
  app.post("/api/orders", async (req: ApiRequest, res, next) => {
    try {
      if (config.paymentMode !== "simulation")
        throw new RequestError(
          503,
          "La prise de commande est momentanément indisponible.",
        );
      const result = await store.submit(req.body, new Date(), () => {
        const recent = (requests.get(req.ip) || []).filter(
          (t) => Date.now() - t < 3600000,
        );
        if (recent.length >= 10)
          throw new RequestError(
            429,
            "Trop de demandes. Appelez la boutique au 01 46 64 26 10.",
          );
        requests.set(req.ip, [...recent, Date.now()]);
      });
      const { reference, status, payment } = result.order;
      if (result.created)
        console.log(`Nouvelle demande ${reference} — consulter /gestion`);
      res.status(result.created ? 201 : 200).json({
        reference,
        status,
        payment,
        items: result.order.items,
      } satisfies OrderConfirmation);
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/admin/orders", auth, async (_req, res, next) => {
    try {
      res.json(await store.list());
    } catch (e) {
      next(e);
    }
  });
  app.patch(
    "/api/admin/orders/:id",
    auth,
    async (req: ApiRequest, res, next) => {
      try {
        const body = isRecord(req.body) ? req.body : {};
        if (
          !requestId({ requestId: req.params.id }) ||
          typeof body.status !== "string" ||
          !orderStatuses.includes(body.status as OrderStatus)
        )
          return res.status(400).json({ message: "Modification invalide." });
        if (
          !(await store.update(
            req.params.id.toLowerCase(),
            body.status as OrderStatus,
          ))
        )
          return res.status(404).json({ message: "Demande introuvable." });
        res.json({ status: body.status });
      } catch (e) {
        next(e);
      }
    },
  );
}
