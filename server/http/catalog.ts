import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import type { ApiRequest } from "./types.ts";
import express from "express";
import { getCatalogSnapshot } from "../../shared/catalog.ts";
import { catalogImageNames } from "../catalog/images.ts";
import { RequestError } from "../storage/contracts.ts";
import { shopIdentity } from "../auth/access.ts";
export function registerCatalogRoutes(
  app: Express,
  services: Services,
  auth: RequestHandler,
) {
  const { catalog, database, shopAuth } = services;
  app.get("/api/catalog", async (_req, res, next) => {
    try {
      res.json(catalog ? await catalog.read() : getCatalogSnapshot());
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/catalog/images/:digest", async (req, res, next) => {
    try {
      const image = await catalog?.image(req.params.digest);
      if (!image) return res.status(404).end();
      res.setHeader("Content-Type", image.mime);
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.send(image.bytes);
    } catch (error) {
      next(error);
    }
  });
  app.get("/api/admin/catalog", auth, async (_req, res, next) => {
    try {
      if (!catalog)
        throw new RequestError(
          400,
          "Le catalogue administrable nécessite PostgreSQL.",
        );
      res.json({ ...(await catalog.read()), images: catalogImageNames });
    } catch (error) {
      next(error);
    }
  });
  app.put(
    "/api/admin/catalog/:kind/:id",
    auth,
    async (req: ApiRequest, res, next) => {
      try {
        if (
          !catalog ||
          !shopAuth ||
          !database ||
          !["products", "extras"].includes(req.params.kind)
        )
          throw new RequestError(400, "Modification de catalogue invalide.");
        const identity = await shopIdentity(shopAuth, database.db, req.headers);
        if (!identity?.ready)
          throw new RequestError(401, "Reconnectez-vous à la boutique.");
        res.json({
          ...(await catalog.save(
            req.params.kind === "products" ? "product" : "extra",
            req.params.id,
            req.body,
            identity.id,
          )),
          images: catalogImageNames,
        });
      } catch (error) {
        next(error);
      }
    },
  );
  app.post(
    "/api/admin/catalog/images",
    auth,
    express.raw({
      type: ["image/webp", "image/jpeg", "image/png"],
      limit: "1500kb",
    }),
    async (req, res, next) => {
      try {
        if (!catalog || !Buffer.isBuffer(req.body))
          throw new RequestError(400, "Image invalide.");
        res.json(await catalog.upload(req.body));
      } catch (error) {
        next(error);
      }
    },
  );
}
