import type { RequestHandler } from "express";
import { timingSafeEqual } from "node:crypto";
import type { Services } from "../services.ts";
import { shopIdentity } from "./access.ts";
export function adminGuard({
  shopAuth,
  database,
  token,
}: Services): RequestHandler {
  const auth: RequestHandler = async (req, res, next) => {
    try {
      if (shopAuth && database) {
        const identity = await shopIdentity(shopAuth, database.db, req.headers);
        if (!identity)
          return res
            .status(401)
            .json({ message: "Connectez-vous à votre espace boutique." });
        if (!identity.ready)
          return res.status(403).json({
            message:
              "Validez la double authentification pour accéder à la boutique.",
          });
        return next();
      }
      const supplied = (req.headers.authorization || "").replace(
        /^Bearer /,
        "",
      );
      const a = Buffer.from(supplied),
        b = Buffer.from(token);
      if (!b.length || a.length !== b.length || !timingSafeEqual(a, b))
        return res.status(401).json({ message: "Clé de gestion incorrecte." });
      next();
    } catch (error) {
      next(error);
    }
  };
  return auth;
}
