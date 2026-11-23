import type { AppEnvironment } from "../../shared/runtime.ts";
export type { AppEnvironment } from "../../shared/runtime.ts";
export type Environment = Record<string, string | undefined>;
export type EmailMode = "disabled" | "sandbox" | "live";
export const validEmail = (value: string) =>
  value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

// NODE_ENV controls runtime optimizations. APP_ENV identifies data and side effects.
export function appEnvironment(env: Environment = process.env): AppEnvironment {
  if (
    env.NODE_ENV &&
    !["development", "production", "test"].includes(env.NODE_ENV)
  )
    throw new Error("NODE_ENV doit valoir development, production ou test.");
  const mode =
    env.APP_ENV || (env.NODE_ENV === "test" ? "test" : "development");
  if (!["development", "demo", "production", "test"].includes(mode))
    throw new Error(
      "APP_ENV doit valoir development, demo, production ou test.",
    );
  if (env.NODE_ENV === "production" && !env.APP_ENV)
    throw new Error("APP_ENV est requis lorsque NODE_ENV=production.");
  if (
    (mode === "production" || mode === "demo") &&
    env.NODE_ENV !== "production"
  )
    throw new Error(
      "La démo compilée et la production nécessitent NODE_ENV=production. Utilisez npm run demo ou npm start.",
    );
  if (mode === "development" && env.NODE_ENV === "production")
    throw new Error(
      "Le développement ne peut pas utiliser NODE_ENV=production.",
    );
  if (mode === "test" && env.NODE_ENV !== "test")
    throw new Error("Les tests nécessitent NODE_ENV=test.");
  return mode as AppEnvironment;
}
export function databaseURL(env: Environment = process.env) {
  const mode = appEnvironment(env),
    value = env.DATABASE_URL?.trim() || "";
  if (!value) {
    if (mode === "production" || mode === "demo")
      throw new Error("DATABASE_URL est requis pour la démo et la production.");
    return "";
  }
  const url = new URL(value);
  if (
    !["postgres:", "postgresql:"].includes(url.protocol) ||
    url.pathname.length < 2
  )
    throw new Error("DATABASE_URL doit désigner une base PostgreSQL.");
  if (
    mode === "test" &&
    !/(?:test|browser|regression|qa)/i.test(decodeURIComponent(url.pathname))
  )
    throw new Error(
      "Les tests exigent une base explicitement nommée test, browser, regression ou qa.",
    );
  return value;
}
export function siteOrigin(env: Environment = process.env) {
  if (!env.BETTER_AUTH_URL) return undefined;
  const mode = appEnvironment(env),
    url = new URL(env.BETTER_AUTH_URL);
  if (
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error("BETTER_AUTH_URL doit être l’origine du site.");
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.protocol !== "https:" &&
    !(mode !== "production" && local && url.protocol === "http:")
  )
    throw new Error(
      "HTTPS est requis pour l’accès boutique hors développement local.",
    );
  return url.origin;
}
export function authSettings(env: Environment = process.env) {
  const secret = env.BETTER_AUTH_SECRET ?? "";
  if (secret.length < 32)
    throw new Error(
      "BETTER_AUTH_SECRET doit contenir au moins 32 caractères aléatoires.",
    );
  const baseURL = siteOrigin(env);
  if (!baseURL)
    throw new Error("BETTER_AUTH_URL est requis pour le compte boutique.");
  return { secret, baseURL };
}
export function privateDataSecret(env: Environment = process.env) {
  const mode = appEnvironment(env);
  const key =
    env.PRIVATE_DATA_SECRET ||
    (mode !== "production" ? env.BETTER_AUTH_SECRET : undefined);
  if (!key || key.length < 32)
    throw new Error(
      "PRIVATE_DATA_SECRET stable (32 caractères minimum) est requis pour les données privées.",
    );
  if (mode === "production" && key === env.BETTER_AUTH_SECRET)
    throw new Error(
      "PRIVATE_DATA_SECRET doit être distinct de BETTER_AUTH_SECRET en production.",
    );
  return key;
}
export function emailSettings(env: Environment = process.env) {
  const environment = appEnvironment(env),
    mode = env.EMAIL_DELIVERY_MODE ?? "disabled";
  if (!["disabled", "sandbox", "live"].includes(mode))
    throw new Error(
      "EMAIL_DELIVERY_MODE doit valoir disabled, sandbox ou live.",
    );
  if (environment === "test" && mode !== "disabled")
    throw new Error("Les tests ne peuvent pas envoyer d’e-mails réels.");
  if (environment !== "production" && mode === "live")
    throw new Error("Les e-mails live sont réservés à APP_ENV=production.");
  if (environment === "production" && mode === "sandbox")
    throw new Error(
      "Le mode sandbox est réservé au développement et à la démo.",
    );
  if (mode === "disabled") return undefined;
  const apiKey = env.BREVO_API_KEY ?? "",
    sender = env.BREVO_SENDER_EMAIL ?? "",
    shopRecipient = env.SHOP_NOTIFICATION_EMAIL ?? "",
    testRecipient = env.EMAIL_TEST_RECIPIENT;
  if (
    !apiKey ||
    !validEmail(sender) ||
    !validEmail(shopRecipient) ||
    (mode === "sandbox" && !validEmail(testRecipient ?? ""))
  )
    throw new Error(
      "Configuration des e-mails incomplète : clé Brevo, expéditeur, adresse boutique et destinataire de test en sandbox.",
    );
  return {
    mode: mode as "sandbox" | "live",
    apiKey,
    sender,
    shopRecipient,
    testRecipient,
  };
}
export function checkoutMode(env: Environment = process.env) {
  const environment = appEnvironment(env),
    mode =
      env.PAYMENT_MODE ??
      (environment === "production" ? "disabled" : "simulation");
  if (mode !== "disabled" && mode !== "simulation")
    throw new Error(
      "PAYMENT_MODE doit valoir disabled ou simulation. Aucun prestataire réel n’est encore intégré.",
    );
  if (environment === "production" && mode === "simulation")
    throw new Error("Les commandes simulées sont interdites en production.");
  return mode;
}
export function runtimeConfig(
  env: Environment = process.env,
  devServer = false,
) {
  const environment = appEnvironment(env);
  if (devServer && environment !== "development")
    throw new Error(
      "Le serveur Vite de développement est interdit hors APP_ENV=development.",
    );
  const db = databaseURL(env),
    paymentMode = checkoutMode(env),
    email = emailSettings(env);
  const port = env.PORT === undefined ? 5173 : Number(env.PORT);
  if (
    !Number.isInteger(port) ||
    port < (environment === "test" ? 0 : 1) ||
    port > 65535
  )
    throw new Error("PORT est invalide.");
  const proxyHops = Number(env.TRUST_PROXY_HOPS ?? 0);
  if (!Number.isInteger(proxyHops) || proxyHops < 0 || proxyHops > 2)
    throw new Error(
      "TRUST_PROXY_HOPS doit valoir 0, 1 ou 2 selon le déploiement.",
    );
  if (db) {
    authSettings(env);
    privateDataSecret(env);
  }
  if (email && !db)
    throw new Error("Les envois d’e-mails nécessitent PostgreSQL.");
  return {
    environment,
    databaseURL: db,
    paymentMode,
    email,
    port,
    proxyHops,
    devServer,
    host:
      env.HOST ||
      (environment === "production" || environment === "demo"
        ? "0.0.0.0"
        : "127.0.0.1"),
    dataDir: env.DATA_DIR || `.data/${environment}`,
    adminToken: env.ADMIN_TOKEN || "",
  };
}
