import { isRecord } from "./types.ts";
import type { BillingAddress } from "./types.ts";

export function normalizeBillingAddress(
  raw: unknown,
  customerName: string,
): BillingAddress | null {
  if (!isRecord(raw)) return null;
  const limits: Record<
    Exclude<keyof BillingAddress, "name">,
    [number, number]
  > = {
    address: [2, 200],
    line2: [0, 200],
    postalCode: [2, 12],
    city: [2, 100],
    country: [2, 80],
  };
  const address: BillingAddress = {
    name: customerName.trim(),
    address: "",
    line2: "",
    postalCode: "",
    city: "",
    country: "",
  };
  for (const key of Object.keys(limits) as (keyof typeof limits)[]) {
    const [min, max] = limits[key];
    const value = key === "line2" && raw[key] === undefined ? "" : raw[key];
    if (
      typeof value !== "string" ||
      value.trim().length < min ||
      value.length > max
    )
      return null;
    address[key] = value.trim();
  }
  if (!/^[\p{L}\d -]+$/u.test(address.postalCode)) return null;
  if (
    /^(france|fr)$/i.test(address.country) &&
    !/^\d{5}$/.test(address.postalCode)
  )
    return null;
  return address;
}
