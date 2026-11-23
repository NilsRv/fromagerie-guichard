import express from "express";
import path from "node:path";
import type { Services } from "../services.ts";
import { publicRoutes, routeRedirects } from "../../shared/routes.ts";
import { products } from "../../shared/catalog.ts";
import { handleError } from "./errors.ts";
export function registerRedirects(app: express.Express) {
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
}
export async function registerFrontend(
  app: express.Express,
  root: string,
  { config, catalog }: Services,
) {
  if (config.devServer) {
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
}
