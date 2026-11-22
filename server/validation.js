import { quoteDiscount } from "./discounts.js";
import { normalizeBillingAddress } from "../src/domain/order.js";
import { pickupError } from "../src/domain/pickup.js";
import {
  normalizeCustomization,
  lineUnitPrice,
  hasUnpricedExtra,
} from "../src/domain/customization.js";
import {
  MAX_QUANTITY,
  MAX_CART_LINES,
  MAX_COMMENT_LENGTH,
} from "../src/domain/constants.js";
import { getProduct } from "../src/catalog.js";
export function validateOrder(body, now = new Date(), balances = {}) {
  const fail = (message) => ({ ok: false, message });
  if (!body || typeof body !== "object")
    return fail("La demande est invalide.");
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
  const cart = validateCart(body.items);
  if (!cart.ok) return cart;
  const items = cart.items;
  const priced = quoteDiscount(body.discountCode, items, balances, now);
  if (!priced.ok) return priced;
  const quote = priced.value;
  if (
    body.payment?.mode !== "simulation" ||
    (quote.total > 0
      ? body.payment?.method !== "card"
      : !["none", "card"].includes(body.payment?.method))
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
      date: body.date,
      slot: body.slot,
      note: body.note.trim(),
      items,
      consent: true,
      requestId: body.requestId,
    },
  };
}

export function validateCart(rawItems) {
  const fail = (message) => ({ ok: false, message });
  if (
    !Array.isArray(rawItems) ||
    !rawItems.length ||
    rawItems.length > MAX_CART_LINES
  )
    return fail("Votre sélection doit contenir entre 1 et 30 articles.");
  const items = [];
  for (const item of rawItems) {
    if (!item || typeof item !== "object")
      return fail("Un article de votre panier est invalide.");
    const product = getProduct(item.id);
    if (
      !product ||
      !product.options.includes(item.option) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > MAX_QUANTITY
    )
      return fail("Un article de votre panier est invalide.");
    const customization = normalizeCustomization(product, item.customization);
    if (customization === null)
      return fail("Les préférences d’un article sont invalides.");
    const unitPrice = lineUnitPrice({
      id: product.id,
      option: item.option,
      customization,
    });
    items.push({
      id: product.id,
      name: product.name,
      option: item.option,
      quantity: item.quantity,
      ...(customization ? { customization } : {}),
      ...(unitPrice !== undefined ? { unitPrice } : {}),
      ...(hasUnpricedExtra({ customization })
        ? { supplementToConfirm: true }
        : {}),
    });
  }
  return { ok: true, items };
}
