import type { Accompaniment, CatalogSnapshot } from "../../shared/catalog";
import { isRecord, orderStatuses } from "../../shared/domain/types";
import type {
  BillingAddress,
  Customization,
  DemoPayment,
  DiscountQuote,
  OrderLine,
  OrderConfirmation,
  Product,
  StoredOrder,
} from "../../shared/domain/types";
import type { pickupDays } from "../../shared/domain/pickup";

// Treat JSON as unknown at network boundaries. TypeScript alone cannot validate
// a stale server, an interrupted response or an incorrectly configured proxy.
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === "string");
const money = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;
const integer = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const numbers = (value: unknown): value is Record<string, number> =>
  isRecord(value) && Object.values(value).every(money);
const stringMap = (value: unknown) =>
  isRecord(value) &&
  Object.values(value).every((item) => typeof item === "string");
const optional = (value: unknown, guard: (value: unknown) => boolean) =>
  value === undefined || guard(value);

export function responseMessage(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.message === "string"
    ? value.message
    : fallback;
}

function isPlateauType(value: unknown) {
  return (
    isRecord(value) &&
    ["id", "name", "description"].every(
      (key) => typeof value[key] === "string",
    ) &&
    ["accompaniments", "available", "visible"].every(
      (key) => typeof value[key] === "boolean",
    ) &&
    strings(value.extraIds) &&
    money(value.priceAdjustment)
  );
}
function isProduct(value: unknown): value is Product {
  return (
    isRecord(value) &&
    ["id", "category", "name", "detail", "image", "allergens"].every(
      (key) => typeof value[key] === "string",
    ) &&
    strings(value.options) &&
    value.options.length > 0 &&
    ["active", "available"].every((key) =>
      optional(value[key], (v) => typeof v === "boolean"),
    ) &&
    ["description", "usage", "tag"].every((key) =>
      optional(value[key], (v) => typeof v === "string"),
    ) &&
    optional(value.unavailableOptions, strings) &&
    optional(
      value.hiddenPeopleOptions,
      (v) => Array.isArray(v) && v.every(integer),
    ) &&
    optional(
      value.unavailablePeople,
      (v) =>
        isRecord(v) &&
        Object.values(v).every((n) => Array.isArray(n) && n.every(integer)),
    ) &&
    optional(value.prices, numbers) &&
    optional(
      value.pricesByPeople,
      (v) => isRecord(v) && Object.values(v).every(numbers),
    ) &&
    optional(value.pricePerKg, money) &&
    optional(value.portionGrams, integer) &&
    optional(
      value.peopleOptions,
      (v) => Array.isArray(v) && v.every(integer),
    ) &&
    optional(value.compositions, stringMap) &&
    optional(value.weightLabels, stringMap) &&
    optional(
      value.photos,
      (v) => strings(v) && v.length >= 1 && v.length <= 5,
    ) &&
    optional(
      value.plateauTypes,
      (v) => Array.isArray(v) && v.length > 0 && v.every(isPlateauType),
    ) &&
    optional(value.optionLabels, stringMap) &&
    optional(value.optionDescriptions, stringMap) &&
    optional(value.hiddenOptions, strings) &&
    optional(value.noteSuggestions, strings)
  );
}
function isExtra(value: unknown): value is Accompaniment {
  return (
    isRecord(value) &&
    ["id", "label", "detail"].every((key) => typeof value[key] === "string") &&
    strings(value.compatibleProducts) &&
    typeof value.available === "boolean" &&
    optional(value.enabled, (v) => typeof v === "boolean") &&
    optional(value.productId, (v) => typeof v === "string") &&
    optional(value.price, money)
  );
}
export function isCatalogSnapshot(value: unknown): value is CatalogSnapshot {
  return (
    isRecord(value) &&
    typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) &&
    value.revision >= 0 &&
    Array.isArray(value.products) &&
    value.products.every(isProduct) &&
    Array.isArray(value.extras) &&
    value.extras.every(isExtra)
  );
}
export function isDiscountQuote(value: unknown): value is DiscountQuote {
  return (
    isRecord(value) &&
    ["subtotal", "discount", "creditApplied", "total"].every((key) =>
      money(value[key]),
    ) &&
    optional(value.code, (v) => typeof v === "string") &&
    optional(value.label, (v) => typeof v === "string") &&
    optional(
      value.kind,
      (v) => v === "percent" || v === "fixed" || v === "voucher",
    ) &&
    optional(value.balanceAfter, money)
  );
}
function isCustomization(value: unknown): value is Customization {
  return (
    isRecord(value) &&
    strings(value.extras) &&
    typeof value.comment === "string" &&
    optional(
      value.occasion,
      (v) => typeof v === "string" && v.length > 0 && v.length <= 60,
    ) &&
    ["portions", "people", "portionGrams"].every((key) =>
      optional(value[key], integer),
    ) &&
    ["occasionLabel", "occasionDescription", "formatLabel"].every((key) =>
      optional(value[key], (v) => typeof v === "string"),
    ) &&
    optional(value.extraLabels, strings)
  );
}
function isOrderLine(value: unknown): value is OrderLine {
  return (
    isRecord(value) &&
    ["id", "name", "option"].every((key) => typeof value[key] === "string") &&
    integer(value.quantity) &&
    optional(value.customization, isCustomization) &&
    optional(value.unitPrice, money) &&
    optional(value.supplementToConfirm, (v) => typeof v === "boolean")
  );
}
function isPayment(value: unknown): value is DemoPayment {
  return (
    isDiscountQuote(value) &&
    isRecord(value) &&
    (value.method === "none" || value.method === "card") &&
    value.mode === "simulation" &&
    value.currency === "EUR" &&
    money(value.amount) &&
    (value.status === "Simulé" || value.status === "Aucun paiement requis")
  );
}
export function isOrderConfirmation(
  value: unknown,
): value is OrderConfirmation & Record<string, unknown> {
  return (
    isRecord(value) &&
    typeof value.reference === "string" &&
    orderStatuses.some((status) => status === value.status) &&
    isPayment(value.payment) &&
    Array.isArray(value.items) &&
    value.items.length > 0 &&
    value.items.every(isOrderLine)
  );
}
function isBillingAddress(value: unknown): value is BillingAddress {
  return (
    isRecord(value) &&
    ["name", "address", "line2", "postalCode", "city", "country"].every(
      (key) => typeof value[key] === "string",
    )
  );
}
export function isStoredOrders(value: unknown): value is StoredOrder[] {
  return (
    Array.isArray(value) &&
    value.every(
      (order: unknown) =>
        isOrderConfirmation(order) &&
        isRecord(order) &&
        [
          "requestId",
          "name",
          "phone",
          "email",
          "date",
          "slot",
          "note",
          "createdAt",
        ].every((key) => typeof order[key] === "string") &&
        optional(order.updatedAt, (v) => typeof v === "string") &&
        isBillingAddress(order.billingAddress) &&
        order.consent === true,
    )
  );
}
export function isPickupAvailability(
  value: unknown,
): value is ReturnType<typeof pickupDays> {
  return (
    Array.isArray(value) &&
    value.every(
      (day: unknown) =>
        isRecord(day) &&
        typeof day.date === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
        strings(day.slots) &&
        day.slots.every((slot) => slot === "Matin" || slot === "Après-midi"),
    )
  );
}
