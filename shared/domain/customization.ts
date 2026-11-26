import { MAX_COMMENT_LENGTH, MAX_PORTIONS } from "./constants.ts";
import {
  getProduct,
  getCatalogSnapshot,
  catalogExtras as accompaniments,
} from "../catalog.ts";
import type { CatalogSnapshot } from "../catalog.ts";
import { isRecord } from "./types.ts";
import type {
  CartLine,
  Customization,
  Occasion,
  OrderLine,
  Product,
} from "./types.ts";

import { plateauTypes, optionLabel } from "../plateau.ts";

export { catalogExtras as accompaniments } from "../catalog.ts";
export function normalizeCustomization(
  product: Product | undefined,
  raw: unknown,
  catalog: CatalogSnapshot = getCatalogSnapshot(),
): Customization | null | undefined {
  if (!product) return null;
  const seasonal = ["raclette", "fondue"].includes(product.id);
  if (raw === undefined) return seasonal ? null : undefined;
  if (!isRecord(raw) || !["plateau", "raclette", "fondue"].includes(product.id))
    return null;
  if (
    typeof raw.comment !== "string" ||
    raw.comment.length > MAX_COMMENT_LENGTH ||
    !Array.isArray(raw.extras)
  )
    return null;
  if (
    product.id === "plateau" &&
    (typeof raw.occasion !== "string" ||
      !plateauTypes(product).some((type) => type.id === raw.occasion))
  )
    return null;
  const count =
    product.id === "raclette" ? (raw.portions ?? raw.people) : raw.people;
  if (
    seasonal &&
    (typeof count !== "number" ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > MAX_PORTIONS)
  )
    return null;
  if (
    product.peopleOptions &&
    (typeof count !== "number" || !product.peopleOptions.includes(count))
  )
    return null;
  const eligible = catalog.extras.filter((extra) =>
    extra.compatibleProducts.includes(product.id),
  );
  const type = plateauTypes(
    product,
    eligible.map((extra) => extra.id),
  ).find((type) => type.id === raw.occasion);
  const allowed = seasonal
    ? eligible.map((x) => x.id)
    : type?.accompaniments
      ? eligible.filter((x) => type.extraIds.includes(x.id)).map((x) => x.id)
      : [];
  if (
    raw.extras.some(
      (id: unknown) => typeof id !== "string" || !allowed.includes(id),
    )
  )
    return null;
  return {
    ...(product.id === "raclette"
      ? { portions: count as number }
      : seasonal
        ? { people: count as number }
        : { occasion: raw.occasion as Occasion }),
    extras: catalog.extras
      .filter((x) => (raw.extras as unknown[]).includes(x.id))
      .map((x) => x.id),
    comment: raw.comment.trim(),
  };
}
const racletteGrams = () => getProduct("raclette")?.portionGrams ?? 250;

export function customizationSummary(config?: Customization) {
  if (!config) return "";
  return [
    config.occasion &&
      `${config.occasionLabel ?? plateauTypes(getProduct("plateau")).find((type) => type.id === config.occasion)?.name ?? config.occasion} · ${config.occasionDescription ?? plateauTypes(getProduct("plateau")).find((type) => type.id === config.occasion)?.description ?? ""}`,
    config.portions &&
      `${config.portions} portion${config.portions > 1 ? "s" : ""} de ${config.portionGrams ?? racletteGrams()} g (${config.portions * (config.portionGrams ?? racletteGrams())} g)`,
    config.people && `${config.people} personne${config.people > 1 ? "s" : ""}`,
    ...(config.extraLabels ??
      (config.extras || []).map(
        (id) => accompaniments.find((x) => x.id === id)?.label,
      )),
    config.comment,
  ]
    .filter(Boolean)
    .join(" · ");
}
export function selectionName(line: CartLine) {
  if (line.id === "plateau") {
    const type = plateauTypes(getProduct("plateau")).find(
      (type) => type.id === (line.customization?.occasion || "fin-de-repas"),
    );
    return `plateau ${(line.customization?.occasionLabel ?? type?.name ?? "personnalisé").toLocaleLowerCase("fr-FR")}`;
  }
  if (["raclette", "fondue"].includes(line.id))
    return `${line.id} ${line.option.toLocaleLowerCase("fr-FR")}`;
  return (
    ("name" in line && typeof line.name === "string"
      ? line.name
      : getProduct(line.id)?.name) || ""
  );
}

export function lineUnitPrice(
  line: Omit<CartLine, "quantity">,
  catalog: CatalogSnapshot = getCatalogSnapshot(),
) {
  const product = getProduct(line.id, catalog);
  const base = product?.pricesByPeople
    ? line.customization?.people === undefined
      ? undefined
      : product.pricesByPeople[line.option]?.[line.customization.people]
    : product?.prices?.[line.option];
  if (typeof base !== "number" || !Number.isFinite(base)) return undefined;
  return (
    Math.round(
      (base *
        (product?.portionGrams
          ? (line.customization?.portions ?? line.customization?.people ?? 1)
          : 1) +
        (product?.id === "plateau"
          ? (plateauTypes(product).find(
              (type) =>
                type.id === (line.customization?.occasion ?? "fin-de-repas"),
            )?.priceAdjustment ?? 0)
          : 0) +
        (line.customization?.extras || []).reduce(
          (sum, id) =>
            sum + (catalog.extras.find((x) => x.id === id)?.price || 0),
          0,
        )) *
        100,
    ) / 100
  );
}
export function lineTotal(
  line: CartLine,
  catalog: CatalogSnapshot = getCatalogSnapshot(),
) {
  const unitPrice = lineUnitPrice(line, catalog);
  return unitPrice === undefined
    ? undefined
    : (Math.round(unitPrice * 100) * (line.quantity ?? 1)) / 100;
}
// Confirmations use the immutable server price, never the current catalogue.
// Keep this separate from cart pricing: a client-supplied unitPrice is not trusted.
export function orderLineTotal(line: OrderLine) {
  return line.unitPrice === undefined
    ? undefined
    : (Math.round(line.unitPrice * 100) * line.quantity) / 100;
}
export function selectionTotal(
  lines: CartLine[],
  catalog: CatalogSnapshot = getCatalogSnapshot(),
) {
  return (
    lines.reduce(
      (cents, line) =>
        cents + Math.round((lineTotal(line, catalog) ?? 0) * 100),
      0,
    ) / 100
  );
}
export function selectionFormat(line: CartLine) {
  const config = line.customization;
  if (line.id === "raclette" && config?.portions)
    return `${config.portions} portion${config.portions > 1 ? "s" : ""} · ${config.portions * (config.portionGrams ?? racletteGrams())} g`;
  if (line.id === "fondue" && config?.people)
    return `${config.people} personnes`;
  return (
    config?.formatLabel ??
    (getProduct(line.id)
      ? optionLabel(getProduct(line.id)!, line.option)
      : line.option)
  );
}
export function accompanimentLabels(line: CartLine) {
  return (line.customization?.extras || [])
    .map((id) => accompaniments.find((item) => item.id === id)?.label)
    .filter(Boolean);
}
export function hasUnpricedExtra(
  line: Pick<CartLine, "customization">,
  catalog: CatalogSnapshot = getCatalogSnapshot(),
) {
  return (line.customization?.extras || []).some(
    (id) =>
      catalog.extras.find((extra) => extra.id === id)?.price === undefined,
  );
}
export function cartLineKey(line: CartLine) {
  const config = line.customization;
  return JSON.stringify([
    line.id,
    line.option,
    config
      ? [
          config.occasion,
          config.people,
          config.portions,
          [...config.extras].sort(),
          config.comment.trim(),
        ]
      : null,
  ]);
}
export function sameCartLine(a: CartLine, b: CartLine) {
  return cartLineKey(a) === cartLineKey(b);
}
