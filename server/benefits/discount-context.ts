import { eq, sql } from "drizzle-orm";
import { promotions, promotionUses, vouchers } from "../db/schema.ts";
import type { VoucherTransaction } from "../db/vouchers.ts";
import type { DiscountOffer } from "../discounts.ts";
import { voucherCodeHash } from "./codes.ts";
import { RequestError } from "../storage/contracts.ts";

// Lock the applicable instrument until the order and its usage have committed.
export async function discountContext(
  tx: VoucherTransaction,
  raw: unknown,
  now: Date,
  lock = false,
) {
  const result: {
    balances: Record<string, number>;
    offers: Record<string, DiscountOffer>;
    promotionId?: string;
  } = { balances: {}, offers: {} };
  if (raw === undefined || raw === "") return result;
  if (typeof raw !== "string" || raw.length > 40)
    throw new RequestError(400, "Ce code n’est pas valide.");
  const code = raw.trim().toUpperCase();
  if (!code) return result;
  const hash = voucherCodeHash(code);
  const voucherQuery = tx
    .select()
    .from(vouchers)
    .where(eq(vouchers.codeHash, hash));
  const [voucher] = lock
    ? await voucherQuery.for("update")
    : await voucherQuery;
  if (voucher) {
    if (voucher.state !== "active" || voucher.expiresAt <= now)
      throw new RequestError(400, "Ce bon d’achat n’est plus disponible.");
    result.balances[code] = voucher.availableCents;
    return result;
  }
  const promoQuery = tx
    .select()
    .from(promotions)
    .where(eq(promotions.codeHash, hash));
  const [promo] = lock ? await promoQuery.for("update") : await promoQuery;
  if (!promo) return result;
  if (!promo.enabled || promo.startsAt > now || promo.expiresAt <= now)
    throw new RequestError(
      400,
      "Ce code promotionnel n’est pas disponible à cette date.",
    );
  const [count] = await tx
    .select({ value: sql<number>`count(*)::int` })
    .from(promotionUses)
    .where(eq(promotionUses.promotionId, promo.id));
  if (promo.maxUses !== null && count.value >= promo.maxUses)
    throw new RequestError(
      400,
      "Ce code promotionnel a atteint sa limite d’utilisation.",
    );
  result.promotionId = promo.id;
  result.offers[code] = {
    kind: promo.kind,
    value: promo.value,
    label: promo.label,
    minimumCents: promo.minimumCents,
  };
  return result;
}
