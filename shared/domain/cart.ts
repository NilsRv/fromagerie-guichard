import { plateauTypes } from "../plateau.ts";
import { isRecord } from "./types.ts";
import type { CartLine, Customization, Product } from "./types.ts";
import { normalizeCustomization, sameCartLine } from "./customization.ts";
import {
  getProduct,
  getCatalogSnapshot,
  productAvailable,
  legacyPlateauIds,
  legacyPlateauOptions,
} from "../catalog.ts";
import { CART_STORAGE_KEY, MAX_QUANTITY, MAX_CART_LINES } from "./constants.ts";
export function normalizeCart(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((value: unknown) => {
      if (!isRecord(value)) return null;
      const id =
        typeof value.id === "string" && legacyPlateauIds.includes(value.id)
          ? "plateau"
          : value.id;
      const option =
        id === "plateau" && typeof value.option === "string"
          ? legacyPlateauOptions[value.option] || value.option
          : value.option;
      const product = typeof id === "string" ? getProduct(id) : undefined;
      if (
        !product ||
        typeof option !== "string" ||
        !product.options.includes(option) ||
        typeof value.quantity !== "number" ||
        !Number.isInteger(value.quantity) ||
        value.quantity <= 0 ||
        value.quantity > MAX_QUANTITY
      )
        return null;
      const customization = normalizeCustomization(
        product,
        value.customization,
      );
      if (customization === null) return null;
      return {
        id: product.id,
        option,
        quantity: value.quantity,
        ...(customization ? { customization } : {}),
      };
    })
    .filter((line): line is CartLine => line !== null)
    .slice(0, MAX_CART_LINES)
    .reduce<CartLine[]>((lines, line) => {
      const existing = lines.find((current) => sameCartLine(current, line));
      if (existing)
        existing.quantity = Math.min(
          MAX_QUANTITY,
          existing.quantity + line.quantity,
        );
      else lines.push(line);
      return lines;
    }, []);
}
export function readCart() {
  try {
    return normalizeCart(
      JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]"),
    );
  } catch {
    return [];
  }
}
export function addCartItem(
  cart: CartLine[],
  product: Pick<Product, "id"> | undefined,
  option: string,
  quantity = 1,
  customization?: Customization,
) {
  return addCartItems(cart, [{ product, option, quantity, customization }]);
}
export function changeCartQuantity(
  cart: CartLine[],
  index: number,
  delta: number,
) {
  return cart.flatMap((line, i) =>
    i === index
      ? line.quantity + delta <= 0
        ? []
        : [{ ...line, quantity: Math.min(MAX_QUANTITY, line.quantity + delta) }]
      : [line],
  );
}

export function addCartItems(cart: CartLine[], entries: unknown): CartLine[] {
  if (!Array.isArray(entries) || !entries.length) return cart;
  let next = cart;
  for (const entry of entries) {
    if (
      !isRecord(entry) ||
      !isRecord(entry.product) ||
      typeof entry.product.id !== "string"
    )
      return cart;
    const product = getProduct(entry.product.id);
    const { option, quantity = 1, customization } = entry;
    if (
      typeof option !== "string" ||
      !product?.options.includes(option) ||
      typeof quantity !== "number" ||
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > MAX_QUANTITY
    )
      return cart;
    const config = normalizeCustomization(product, customization);
    if (
      !productAvailable(product, option, config?.people) ||
      config?.extras.some(
        (id) =>
          !getCatalogSnapshot().extras.find((extra) => extra.id === id)
            ?.available,
      )
    )
      return cart;
    if (config === null) return cart;
    if (
      product.id === "plateau" &&
      !plateauTypes(product).some(
        (type) =>
          type.id === (config?.occasion ?? "fin-de-repas") &&
          type.available &&
          type.visible,
      )
    )
      return cart;
    const candidate = {
      id: product.id,
      option,
      quantity,
      ...(config ? { customization: config } : {}),
    };
    const existing = next.find((line) => sameCartLine(line, candidate));
    if (existing) {
      if (existing.quantity + quantity > MAX_QUANTITY) return cart;
      next = next.map((line) =>
        line === existing
          ? { ...line, quantity: line.quantity + quantity }
          : line,
      );
    } else {
      if (next.length >= MAX_CART_LINES) return cart;
      next = [...next, candidate];
    }
  }
  return next;
}

// Editing a note may merge two otherwise identical lines. Preserve the original
// position when no merge occurs, and reject an edit that would exceed the cap.
export function changeCartComment(
  cart: CartLine[],
  index: number,
  comment: string,
) {
  const line = cart[index];
  if (line?.id !== "plateau") return cart;
  const remaining = cart.filter((_, i) => i !== index);
  const next = addCartItem(
    remaining,
    getProduct(line.id),
    line.option,
    line.quantity,
    {
      occasion: "fin-de-repas",
      extras: [],
      ...line.customization,
      comment,
    },
  );
  if (next === remaining) return cart;
  return next.length === cart.length
    ? cart.map((current, i) => (i === index ? next.at(-1)! : current))
    : next;
}
