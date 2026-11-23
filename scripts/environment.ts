import { existsSync } from "node:fs";
import { loadEnvFile } from "node:process";
import type { AppEnvironment } from "../server/config/environment.ts";
export function loadEnvironment(mode: string): AppEnvironment {
  if (!["development", "demo", "production"].includes(mode))
    throw new Error("Environnement requis : development, demo ou production.");
  const file = mode === "development" ? ".env" : `.env.${mode}`;
  if (existsSync(file)) loadEnvFile(file);
  if (process.env.APP_ENV && process.env.APP_ENV !== mode)
    throw new Error(`APP_ENV ne correspond pas à ${mode}.`);
  const nodeEnv = mode === "development" ? "development" : "production";
  if (process.env.NODE_ENV && process.env.NODE_ENV !== nodeEnv)
    throw new Error(`NODE_ENV incompatible avec ${mode}.`);
  process.env.APP_ENV = mode;
  process.env.NODE_ENV = nodeEnv;
  return mode as AppEnvironment;
}
