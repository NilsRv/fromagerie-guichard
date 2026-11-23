import type { Express } from "express";
import type { Services } from "../services.ts";
import type { RequestHandler } from "express";
import { toNodeHandler } from "better-auth/node";
import { shopIdentity } from "../auth/access.ts";
export function registerAuthRoutes(
  app: Express,
  services: Services,
  _auth: RequestHandler,
) {
  const { shopAuth, database, recoverySender } = services;
  if (shopAuth) {
    const authPosts = new Set([
      "/sign-in/email",
      "/sign-out",
      "/request-password-reset",
      "/reset-password",
      "/two-factor/enable",
      "/two-factor/verify-totp",
      "/two-factor/verify-backup-code",
    ]);
    app.all("/api/auth/*", async (req, res, next) => {
      try {
        // Only expose the flows used by this private shop, not account-management APIs.
        const route = req.path.slice("/api/auth".length);
        const allowed =
          req.method === "POST"
            ? authPosts.has(route)
            : req.method === "GET" &&
              (route === "/get-session" ||
                /^\/reset-password\/[^/]+$/.test(route));
        if (!allowed)
          return res.status(404).json({ message: "Ressource introuvable." });
        if (route === "/two-factor/enable" && database) {
          const identity = await shopIdentity(
            shopAuth,
            database.db,
            req.headers,
          );
          if (!identity || (!identity.setupRequired && !identity.ready))
            return res.status(403).json({
              message:
                "Validez votre identité avant de modifier votre authentification.",
            });
        }
        // Never let a caller choose the address used for authentication rate limits.
        req.headers["x-shop-client-ip"] = req.ip || req.socket.remoteAddress;
        return await toNodeHandler(shopAuth)(req, res);
      } catch (error) {
        next(error);
      }
    });
  } else {
    app.use("/api/auth", (_req, res) =>
      res.status(404).json({
        message:
          "Authentification par compte non disponible dans la démo fichiers.",
      }),
    );
  }
  app.get("/api/admin/session", async (req, res, next) => {
    try {
      if (!shopAuth || !database)
        return res.json({ mode: "demo-key", authenticated: false });
      const identity = await shopIdentity(shopAuth, database.db, req.headers);
      res.json({
        mode: "account",
        recoveryEnabled: Boolean(recoverySender),
        authenticated: identity?.ready ?? false,
        setupRequired: identity?.setupRequired ?? false,
        ...(identity
          ? { user: { name: identity.name, email: identity.email } }
          : {}),
      });
    } catch (error) {
      next(error);
    }
  });
}
