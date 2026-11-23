import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import type { ApiRequest } from "./types.ts";
import {
  pickupDays,
  dateOffset,
  workPeriods,
  PICKUP_MAX_DAYS,
} from "../../shared/domain/pickup.ts";
import { RequestError } from "../storage/contracts.ts";
import { isRecord } from "../../shared/domain/types.ts";
export function registerPickupRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { store } = services;
  app.get("/api/pickup/availability", async (_req, res, next) => {
    try {
      const closed = await store.closures();
      res.json(
        pickupDays()
          .map((day) => ({
            ...day,
            slots: day.slots.filter(
              (slot) =>
                !closed.some(
                  (item) =>
                    item.date === day.date &&
                    item.period ===
                      (slot === "Matin" ? "morning" : "afternoon"),
                ),
            ),
          }))
          .filter((day) => day.slots.length),
      );
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/admin/pickup/closures", auth, async (_req, res, next) => {
    try {
      res.json(await store.closures());
    } catch (error) {
      next(error);
    }
  });
  app.put(
    "/api/admin/pickup/closures",
    auth,
    async (req: ApiRequest, res, next) => {
      try {
        const body = isRecord(req.body) ? req.body : {};
        const date = typeof body.date === "string" ? body.date : "";
        const parsed = new Date(date + "T12:00:00Z");
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
          !Number.isFinite(parsed.getTime()) ||
          parsed.toISOString().slice(0, 10) !== date ||
          date < dateOffset(0) ||
          date > dateOffset(PICKUP_MAX_DAYS) ||
          (body.period !== "morning" && body.period !== "afternoon") ||
          typeof body.closed !== "boolean" ||
          (body.reason !== undefined &&
            (typeof body.reason !== "string" || body.reason.length > 500)) ||
          !workPeriods(date).some(
            (p) =>
              p.slot === (body.period === "morning" ? "Matin" : "Après-midi"),
          )
        )
          throw new RequestError(400, "Fermeture de créneau invalide.");
        await store.setClosure(
          {
            date,
            period: body.period,
            reason: typeof body.reason === "string" ? body.reason.trim() : "",
          },
          body.closed,
        );
        res.json({ closed: body.closed });
      } catch (error) {
        next(error);
      }
    },
  );
}
