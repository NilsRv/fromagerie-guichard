import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { twoFactor } from "better-auth/plugins";
import type { createDatabase } from "../db/client.ts";
import { resetPasswordSender } from "./recovery.ts";
import * as schema from "./schema.ts";

export function authSettings() {
  const secret = process.env.BETTER_AUTH_SECRET ?? "";
  const rawURL = process.env.BETTER_AUTH_URL ?? "";
  if (secret.length < 32)
    throw new Error(
      "BETTER_AUTH_SECRET doit contenir au moins 32 caractères aléatoires.",
    );
  const url = new URL(rawURL);
  if (
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  )
    throw new Error("BETTER_AUTH_URL doit être l’origine du site.");
  if (
    url.protocol !== "https:" &&
    !(
      process.env.NODE_ENV !== "production" &&
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw new Error("HTTPS est requis pour l’accès boutique.");
  return { secret, baseURL: url.origin };
}
export function createShopAuth(
  db: ReturnType<typeof createDatabase>["db"],
  sendResetPassword = resetPasswordSender(),
) {
  const settings = authSettings();
  return betterAuth({
    ...settings,
    appName: "Fromagerie Guichard",
    basePath: "/api/auth",
    trustedOrigins: [settings.baseURL],
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 15 * 60,
      ...(sendResetPassword ? { sendResetPassword } : {}),
    },
    user: {
      additionalFields: {
        shopAccess: { type: "boolean", defaultValue: false, input: false },
      },
    },
    session: {
      expiresIn: 8 * 60 * 60,
      updateAge: 30 * 60,
      cookieCache: { enabled: false },
      additionalFields: {
        shopVerified: { type: "boolean", defaultValue: false, input: false },
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/request-password-reset": { window: 60, max: 3 },
        "/sign-in/email": { window: 60, max: 5 },
        "/two-factor/*": { window: 60, max: 10 },
      },
    },
    plugins: [
      twoFactor({
        issuer: "Fromagerie Guichard",
        accountLockout: { maxFailedAttempts: 5, durationSeconds: 900 },
      }),
    ],
    databaseHooks: {
      session: {
        create: {
          before: async (session, context) => ({
            data: {
              ...session,
              // Merely enabling 2FA on the account must not validate an old password-only session.
              shopVerified:
                context?.path === "/two-factor/verify-totp" ||
                context?.path === "/two-factor/verify-backup-code",
            },
          }),
        },
      },
    },
    advanced: {
      useSecureCookies: settings.baseURL.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["x-shop-client-ip"] },
    },
  });
}
export type ShopAuth = ReturnType<typeof createShopAuth>;
