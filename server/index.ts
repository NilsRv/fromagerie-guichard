import { createBenefitsService } from "./benefits/service.ts";
import { publicRoutes, routeRedirects } from "../src/routes.ts";
import express from "express";
import type { ErrorRequestHandler, Request, RequestHandler } from "express";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { getCatalogSnapshot, products } from "../src/catalog.ts";
import { createCatalogService } from "./catalog/store.ts";
import { catalogImageNames } from "./catalog/images.ts";
import { createOrderStore } from "./storage/index.ts";
import { RequestError, requestId } from "./storage/contracts.ts";
import {
  pickupDays,
  workPeriods,
  dateOffset,
  PICKUP_MAX_DAYS,
} from "../src/domain/pickup.ts";
import { isRecord, orderStatuses } from "../src/domain/types.ts";
import type { OrderStatus } from "../src/domain/types.ts";
import { errorKind } from "./errors.ts";
import { toNodeHandler } from "better-auth/node";
import { createDatabase } from "./db/client.ts";
import { resetPasswordSender } from "./auth/recovery.ts";
import { createShopAuth } from "./auth/config.ts";
import { shopIdentity } from "./auth/access.ts";
import * as authSchema from "./auth/schema.ts";
import { emailConfig } from "./email/config.ts";
import { createEmailQueue, startEmailProcessor } from "./email/queue.ts";
import { privateDataSecret } from "./private-data.ts";
import { createShortageService } from "./shortages/service.ts";
type ApiRequest = Request<Record<string, string>, unknown, unknown>;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const data = process.env.DATA_DIR || path.join(root, ".data");
await mkdir(data, { recursive: true, mode: 0o700 });
const database = process.env.DATABASE_URL
  ? createDatabase(process.env.DATABASE_URL)
  : undefined;
const store = await createOrderStore(data, database);
const benefits = database ? createBenefitsService(database.db) : undefined;
const catalog = database ? createCatalogService(database.db) : undefined;
const shortages = database ? createShortageService(database.db) : undefined;
const shopAuth = database ? createShopAuth(database.db) : undefined;
if (database) {
  if (process.env.NODE_ENV === "production") privateDataSecret();
  try {
    for (const table of Object.values(authSchema))
      await database.db.select().from(table).limit(0);
  } catch (error) {
    await store.close();
    throw error;
  }
}
let token = process.env.ADMIN_TOKEN || "";
if (!database && !token) {
  try {
    token = (await readFile(path.join(data, "admin-token"), "utf8")).trim();
  } catch {
    token = randomBytes(24).toString("hex");
    await writeFile(path.join(data, "admin-token"), token, { mode: 0o600 });
  }
}
const deliveryConfig = emailConfig();
if (deliveryConfig && !database)
  throw new Error("Les notifications de commande nécessitent PostgreSQL.");
const emailQueue = database
  ? createEmailQueue(database.db, deliveryConfig)
  : undefined;
const emailProcessor =
  emailQueue && deliveryConfig ? startEmailProcessor(emailQueue) : undefined;
const app = express();
app.disable("x-powered-by");
const proxyHops = Number(process.env.TRUST_PROXY_HOPS ?? 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 2)
  throw new Error(
    "TRUST_PROXY_HOPS doit valoir 0, 1 ou 2 selon le déploiement.",
  );
app.set("trust proxy", proxyHops);
app.use((req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  next();
});
for (const [source, destination] of Object.entries(routeRedirects)) {
  app.get(source, (req, res) =>
    res.redirect(
      301,
      destination +
        (req.originalUrl.includes("?")
          ? req.originalUrl.slice(req.originalUrl.indexOf("?"))
          : ""),
    ),
  );
}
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
        const identity = await shopIdentity(shopAuth, database.db, req.headers);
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
  app.use("/api/auth", (req, res) =>
    res.status(404).json({
      message:
        "Authentification par compte non disponible dans la démo fichiers.",
    }),
  );
}
app.use("/api", express.json({ limit: "80kb" }));
app.get("/api/admin/session", async (req, res, next) => {
  try {
    if (!shopAuth || !database)
      return res.json({ mode: "demo-key", authenticated: false });
    const identity = await shopIdentity(shopAuth, database.db, req.headers);
    res.json({
      mode: "account",
      recoveryEnabled: Boolean(resetPasswordSender()),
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
const requests = new Map<string | undefined, number[]>();

app.get("/api/catalog", async (req, res, next) => {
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
app.get("/api/pickup/availability", async (req, res, next) => {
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
                  item.period === (slot === "Matin" ? "morning" : "afternoon"),
              ),
          ),
        }))
        .filter((day) => day.slots.length),
    );
  } catch (error) {
    next(error);
  }
});
app.post("/api/orders", async (req: ApiRequest, res, next) => {
  try {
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
    res
      .status(result.created ? 201 : 200)
      .json({ reference, status, payment, items: result.order.items });
  } catch (error) {
    next(error);
  }
});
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
    const supplied = (req.headers.authorization || "").replace(/^Bearer /, "");
    const a = Buffer.from(supplied),
      b = Buffer.from(token);
    if (!b.length || a.length !== b.length || !timingSafeEqual(a, b))
      return res.status(401).json({ message: "Clé de gestion incorrecte." });
    next();
  } catch (error) {
    next(error);
  }
};
app.get("/api/admin/orders", auth, async (req, res, next) => {
  try {
    res.json(await store.list());
  } catch (e) {
    next(e);
  }
});
app.patch("/api/admin/orders/:id", auth, async (req: ApiRequest, res, next) => {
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
});
// Personal action tokens are sent in bodies, never in request URLs or logs.
const actionRates = new Map<string, { count: number; until: number }>();
const actionLimit: RequestHandler = (req, res, next) => {
  const now = Date.now();
  for (const [key, value] of actionRates)
    if (value.until <= now) actionRates.delete(key);
  const key = req.ip ?? "unknown";
  const entry = actionRates.get(key) ?? { count: 0, until: now + 60_000 };
  if (entry.count >= 30 || (!actionRates.has(key) && actionRates.size >= 1000))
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
app.get("/api/admin/benefits", auth, async (req, res, next) => {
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
app.get("/api/admin/catalog", auth, async (req, res, next) => {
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
app.get("/api/admin/emails", auth, async (req, res, next) => {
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
app.get("/api/admin/pickup/closures", auth, async (req, res, next) => {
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
app.use("/api", (req, res) =>
  res.status(404).json({ message: "Ressource introuvable." }),
);
const handleError: ErrorRequestHandler = (err: unknown, req, res, next) => {
  if (!(err instanceof RequestError))
    console.error("Erreur requête:", errorKind(err));
  res
    .status(
      err instanceof RequestError
        ? err.status
        : isRecord(err) && err.type === "entity.too.large"
          ? 413
          : err instanceof SyntaxError
            ? 400
            : 500,
    )
    .json({
      message:
        err instanceof RequestError
          ? err.message
          : "La demande n’a pas pu être enregistrée. Réessayez ou appelez la boutique.",
    });
};
app.use(handleError);
if (process.argv.includes("--dev")) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root,
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);
} else {
  app.use(
    "/assets",
    express.static(path.join(root, "dist/assets"), {
      maxAge: "1y",
      immutable: true,
    }),
  );
  app.use(
    express.static(path.join(root, "dist"), { index: false, maxAge: "1h" }),
  );
  app.get("*", async (req, res, next) => {
    try {
      const route = req.path.replace(/\/$/, "") || "/";
      if (route === "/gestion" || route === "/votre-choix")
        res.setHeader("X-Robots-Tag", "noindex, nofollow");
      res
        .status(
          publicRoutes.has(route) ||
            (catalog ? (await catalog.read()).products : products).some(
              (p) => p.active !== false && route === `/produit/${p.id}`,
            )
            ? 200
            : 404,
        )
        .sendFile(path.join(root, "dist/index.html"));
    } catch (error) {
      handleError(error, req, res, next);
    }
  });
}
const port = process.env.PORT === undefined ? 5173 : Number(process.env.PORT);
const server = app.listen(port, process.env.HOST || "127.0.0.1", () => {
  const address = server.address();
  if (address && typeof address !== "string")
    console.log(
      `Fromagerie Guichard → http://localhost:${address.port}\nGestion : /gestion (${shopAuth ? "compte boutique et double authentification" : "clé privée de démonstration"})`,
    );
});
server.on("error", (error) => {
  console.error(error.message);
  process.exit(1);
});

let shuttingDown = false;
async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;
  const timeout = setTimeout(() => process.exit(1), 20_000);
  timeout.unref();
  server.close(async () => {
    try {
      await emailProcessor?.stop();
      await store.close();
    } finally {
      clearTimeout(timeout);
      process.exit(0);
    }
  });
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
