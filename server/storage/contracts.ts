import { createHash } from "node:crypto";
import { isRecord } from "../../shared/domain/types.ts";
import type {
  PickupClosure,
  DiscountQuote,
  OrderStatus,
  StoredOrder,
  ValidationResult,
} from "../../shared/domain/types.ts";

export class RequestError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
export type { PickupClosure } from "../../shared/domain/types.ts";
export interface OrderStore {
  quote(
    code: unknown,
    items: unknown,
    revision?: unknown,
  ): Promise<ValidationResult<DiscountQuote>>;
  submit(
    body: unknown,
    now: Date,
    beforeCreate: () => void,
  ): Promise<{ order: StoredOrder; created: boolean }>;
  list(): Promise<StoredOrder[]>;
  update(requestId: string, status: OrderStatus): Promise<boolean>;
  closures(): Promise<PickupClosure[]>;
  setClosure(closure: PickupClosure, closed: boolean): Promise<void>;
  close(): Promise<void>;
}
export function requestId(body: unknown) {
  return isRecord(body) &&
    typeof body.requestId === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      body.requestId,
    )
    ? body.requestId.toLowerCase()
    : undefined;
}
// Only client intent participates: never retain card data, client prices or totals.
export function requestFingerprint(body: unknown): string {
  const value = isRecord(body) ? body : {};
  const fields = ["name", "email", "phone", "date", "slot", "note", "consent"];
  const intent: Record<string, unknown> = Object.fromEntries(
    fields.map((key) => [key, value[key]]),
  );
  intent.discountCode =
    typeof value.discountCode === "string"
      ? value.discountCode.trim().toUpperCase()
      : value.discountCode;
  const billing = isRecord(value.billingAddress) ? value.billingAddress : {};
  intent.billingAddress = Object.fromEntries(
    ["name", "address", "line2", "postalCode", "city", "country"].map((key) => [
      key,
      billing[key],
    ]),
  );
  intent.items = Array.isArray(value.items)
    ? value.items.map((item) => {
        if (!isRecord(item)) return item;
        const custom = isRecord(item.customization)
          ? item.customization
          : undefined;
        return {
          id: item.id,
          option: item.option,
          quantity: item.quantity,
          customization: custom
            ? Object.fromEntries(
                ["occasion", "people", "portions", "extras", "comment"].map(
                  (key) => [key, custom[key]],
                ),
              )
            : undefined,
        };
      })
    : value.items;
  const payment = isRecord(value.payment) ? value.payment : {};
  intent.payment = { method: payment.method, mode: payment.mode };
  return createHash("sha256").update(JSON.stringify(intent)).digest("hex");
}
export function assertSameRequest(existing: string, incoming: string) {
  if (existing !== incoming)
    throw new RequestError(
      409,
      "Cette tentative de commande a été modifiée. Revenez au panier avant de réessayer.",
    );
}
