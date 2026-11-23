import type { PublicRuntime } from "../shared/runtime.ts";
let runtime: PublicRuntime = {
  environment: "production",
  checkoutEnabled: false,
};
export const getRuntime = () => runtime;
export async function loadRuntime() {
  const response = await fetch("/api/runtime", {
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("Configuration du site indisponible.");
  const value = await response.json();
  if (
    !value ||
    !["development", "demo", "production", "test"].includes(
      value.environment,
    ) ||
    typeof value.checkoutEnabled !== "boolean"
  )
    throw new Error("Configuration du site invalide.");
  runtime = value;
}
