import { getCatalogSnapshot, type CatalogSnapshot } from "../shared/catalog.ts";
import { selectionTotal } from "../shared/domain/customization.ts";
import type {
  CartLine,
  DiscountKind,
  DiscountQuote,
  ValidationResult,
  VoucherUse,
} from "../shared/domain/types.ts";

// Demo offers only. Voucher consumption is stored separately from customer orders.
export type DiscountOffer = {
  kind: DiscountKind;
  value: number;
  label: string;
  expiresAt?: string;
  minimumCents?: number;
};
const offers: Record<string, DiscountOffer> = {
  GUICHARD10: { kind: "percent", value: 10, label: "Réduction de 10 %" },
  BIENVENUE5: { kind: "fixed", value: 500, label: "Réduction de 5 €" },
  BON50: { kind: "voucher", value: 5000, label: "Bon d’achat" },
  BON100: { kind: "voucher", value: 10000, label: "Bon d’achat" },
};
export function quoteDiscount(
  rawCode: unknown,
  items: CartLine[],
  balances: Record<string, number> = {},
  now = new Date(),
  catalog: CatalogSnapshot = getCatalogSnapshot(),
  availableOffers: Record<string, DiscountOffer> = offers,
): ValidationResult<DiscountQuote> {
  const fail = (message: string): ValidationResult<DiscountQuote> => ({
    ok: false,
    message,
  });
  if (
    rawCode !== undefined &&
    (typeof rawCode !== "string" || rawCode.length > 40)
  )
    return fail("Ce code n’est pas valide.");
  const code = (typeof rawCode === "string" ? rawCode : "")
    .trim()
    .toUpperCase();
  const subtotalCents = Math.round(selectionTotal(items, catalog) * 100);
  const offer: DiscountOffer | null = code
    ? (availableOffers[code] ??
      (Object.hasOwn(balances, code)
        ? { kind: "voucher", value: balances[code], label: "Bon d’achat" }
        : null))
    : null;
  if (code && !offer)
    return fail("Ce code n’est pas reconnu. Vérifiez-le et réessayez.");
  if (offer?.expiresAt && now > new Date(offer.expiresAt))
    return fail("Ce code a expiré.");
  if (offer?.minimumCents && subtotalCents < offer.minimumCents)
    return fail("Le montant de votre panier ne permet pas d’utiliser ce code.");
  let discountCents = 0,
    creditCents = 0,
    balanceAfter;
  if (offer?.kind === "percent")
    discountCents = Math.min(
      subtotalCents,
      Math.round((subtotalCents * offer.value) / 100),
    );
  if (offer?.kind === "fixed")
    discountCents = Math.min(subtotalCents, offer.value);
  if (offer?.kind === "voucher") {
    const balance = Object.hasOwn(balances, code)
      ? balances[code]
      : offer.value;
    if (!Number.isSafeInteger(balance) || balance <= 0)
      return fail("Ce bon d’achat a déjà été utilisé en totalité.");
    creditCents = Math.min(subtotalCents, balance);
    balanceAfter = (balance - creditCents) / 100;
  }
  return {
    ok: true,
    value: {
      subtotal: subtotalCents / 100,
      discount: discountCents / 100,
      creditApplied: creditCents / 100,
      total: Math.max(0, subtotalCents - discountCents - creditCents) / 100,
      ...(offer ? { code, kind: offer.kind, label: offer.label } : {}),
      ...(balanceAfter !== undefined ? { balanceAfter } : {}),
    },
  };
}
export function voucherBalances(uses: VoucherUse[], exceptRequestId?: unknown) {
  const balances = Object.fromEntries(
    Object.entries(offers)
      .filter(([, offer]) => offer.kind === "voucher")
      .map(([code, offer]) => [code, offer.value]),
  );
  for (const use of uses) {
    if (use.requestId !== exceptRequestId && Object.hasOwn(balances, use.code))
      balances[use.code] -= use.cents;
  }
  return balances;
}
