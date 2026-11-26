// One optimized frontend artifact is shared by demo and production.
// Runtime capabilities come from /api/runtime, never from bundled server secrets.
process.env.NODE_ENV = "production";
if (process.env.NETLIFY === "true") {
  const { runtimeConfig } = await import("../server/config/environment.ts");
  const config = runtimeConfig();
  if (config.environment !== "demo")
    throw new Error("Ce déploiement Netlify nécessite APP_ENV=demo.");
  if (config.paymentMode !== "simulation" || config.email)
    throw new Error(
      "Configurer PAYMENT_MODE=simulation et EMAIL_DELIVERY_MODE=disabled pour la démo Netlify.",
    );
}
const { build } = await import("vite");
await build({ mode: "production" });

export {};
