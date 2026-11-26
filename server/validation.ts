import { plateauTypes, optionLabel } from "../shared/plateau.ts";
import { checkoutMode } from "./config/environment.ts";
import { quoteDiscount } from "./discounts.ts";
import type { DiscountOffer } from "./discounts.ts";
import { normalizeBillingAddress } from "../shared/domain/order.ts";
import { pickupError } from "../shared/domain/pickup.ts";
import {
  normalizeCustomization,
  lineUnitPrice,
  hasUnpricedExtra,
} from "../shared/domain/customization.ts";
import {
  MAX_QUANTITY,
  MAX_CART_LINES,
  MAX_COMMENT_LENGTH,
} from "../shared/domain/constants.ts";
import {
  getProduct,
  getCatalogSnapshot,
  productAvailable,
} from "../shared/catalog.ts";
import type { CatalogSnapshot } from "../shared/catalog.ts";
import { isRecord } from "../shared/domain/types.ts";
import type {
  OrderLine,
  ValidatedOrder,
  ValidationResult,
} from "../shared/domain/types.ts";

export function validateOrder(
  body: unknown,
  now = new Date(),
  balances: Record<string, number> = {},
  catalog: CatalogSnapshot = getCatalogSnapshot(),
  offers?: Record<string, DiscountOffer>,
): ValidationResult<ValidatedOrder> {
  const fail = (message: string): { ok: false; message: string } => ({
    ok: false,
    message,
  });
  if (checkoutMode() !== "simulation")
    return fail("La prise de commande est momentanément indisponible.");
  if (!isRecord(body)) return fail("La demande est invalide.");
  if (
    typeof body.requestId !== "string" ||
    !/^[0-9a-f-]{36}$/i.test(body.requestId)
  )
    return fail("Veuillez réessayer depuis votre panier.");
  if (
    typeof body.name !== "string" ||
    body.name.trim().length < 2 ||
    body.name.length > 100
  )
    return fail("Indiquez votre nom (2 à 100 caractères).");
  if (
    typeof body.phone !== "string" ||
    !/^\+?[\d\s().-]{8,25}$/.test(body.phone) ||
    body.phone.replace(/\D/g, "").length < 9
  )
    return fail("Indiquez un numéro de téléphone valide.");
  if (
    typeof body.email !== "string" ||
    body.email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
  )
    return fail("Indiquez une adresse e-mail valide.");
  const billingAddress = normalizeBillingAddress(
    body.billingAddress,
    body.name,
  );
  if (!billingAddress) return fail("Complétez votre adresse de facturation.");
  const pickupProblem = pickupError(body.date, body.slot, now);
  if (pickupProblem) return fail(pickupProblem);
  if (body.consent !== true)
    return fail("Votre accord est nécessaire pour traiter votre demande.");
  if (typeof body.note !== "string" || body.note.length > MAX_COMMENT_LENGTH)
    return fail(
      `Votre commentaire doit contenir au plus ${MAX_COMMENT_LENGTH} caractères.`,
    );
  const cart = validateCart(body.items, catalog);
  if (!cart.ok) return cart;
  const items = cart.items;
  const priced = quoteDiscount(
    body.discountCode,
    items,
    balances,
    now,
    catalog,
    offers,
  );
  if (!priced.ok) return priced;
  const quote = priced.value;
  if (
    body.expectedTotal !== undefined &&
    (typeof body.expectedTotal !== "number" ||
      !Number.isFinite(body.expectedTotal) ||
      Math.round(body.expectedTotal * 100) !== Math.round(quote.total * 100))
  )
    return fail(
      "Le montant à payer a changé. Vérifiez le récapitulatif avant de confirmer à nouveau.",
    );
  if (
    !isRecord(body.payment) ||
    body.payment.mode !== "simulation" ||
    (quote.total > 0
      ? body.payment?.method !== "card"
      : body.payment.method !== "none" && body.payment.method !== "card")
  )
    return fail(
      "Choisissez un moyen de paiement adapté au montant de la commande.",
    );
  return {
    ok: true,
    value: {
      name: body.name.trim(),
      phone: body.phone.trim(),
      email: body.email.trim(),
      billingAddress,
      payment: {
        ...quote,
        method: quote.total === 0 ? "none" : "card",
        mode: "simulation",
        status: quote.total === 0 ? "Aucun paiement requis" : "Simulé",
        amount: quote.total,
        currency: "EUR",
      },
      // pickupError validates these fields at runtime before this return.
      date: body.date as string,
      slot: body.slot as string,
      note: body.note.trim(),
      items,
      consent: true,
      requestId: body.requestId,
    },
  };
}

export function validateCart(
  rawItems: unknown,
  catalog: CatalogSnapshot = getCatalogSnapshot(),
): { ok: true; items: OrderLine[] } | { ok: false; message: string } {
  const fail = (message: string): { ok: false; message: string } => ({
    ok: false,
    message,
  });
  if (
    !Array.isArray(rawItems) ||
    !rawItems.length ||
    rawItems.length > MAX_CART_LINES
  )
    return fail("Votre sélection doit contenir entre 1 et 30 articles.");
  const items: OrderLine[] = [];
  for (const item of rawItems as unknown[]) {
    if (!isRecord(item))
      return fail("Un article de votre panier est invalide.");
    const product =
      typeof item.id === "string" ? getProduct(item.id, catalog) : undefined;
    if (
      !product ||
      typeof item.option !== "string" ||
      !product.options.includes(item.option) ||
      typeof item.quantity !== "number" ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY
    )
      return fail("Un article de votre panier est invalide.");
    const customization = normalizeCustomization(
      product,
      item.customization === undefined && product.id === "plateau"
        ? { occasion: "fin-de-repas", extras: [], comment: "" }
        : item.customization,
      catalog,
    );
    if (customization === null)
      return fail("Les préférences d’un article sont invalides.");
    if (
      !productAvailable(product, item.option, customization?.people) ||
      (product.id === "plateau" &&
        !plateauTypes(product).some(
          (type) =>
            type.id === (customization?.occasion ?? "fin-de-repas") &&
            type.available &&
            type.visible,
        )) ||
      customization?.extras.some(
        (id) => !catalog.extras.find((extra) => extra.id === id)?.available,
      )
    )
      return fail(
        "Un produit, un format ou un accompagnement n’est plus disponible. Ajustez votre panier.",
      );
    const unitPrice = lineUnitPrice(
      {
        id: product.id,
        option: item.option,
        customization,
      },
      catalog,
    );
    items.push({
      id: product.id,
      name: product.name,
      option: item.option,
      quantity: item.quantity,
      ...(customization
        ? {
            customization: {
              ...customization,
              ...(product.id === "plateau"
                ? {
                    occasionLabel: plateauTypes(product).find(
                      (type) => type.id === customization.occasion,
                    )?.name,
                    occasionDescription: plateauTypes(product).find(
                      (type) => type.id === customization.occasion,
                    )?.description,
                    formatLabel: optionLabel(product, item.option),
                  }
                : {}),
              extraLabels: customization.extras.map(
                (id) => catalog.extras.find((extra) => extra.id === id)!.label,
              ),
              ...(product.portionGrams
                ? { portionGrams: product.portionGrams }
                : {}),
            },
          }
        : {}),
      ...(unitPrice !== undefined ? { unitPrice } : {}),
      ...(hasUnpricedExtra({ customization }, catalog)
        ? { supplementToConfirm: true }
        : {}),
    });
  }
  return { ok: true, items };
}
