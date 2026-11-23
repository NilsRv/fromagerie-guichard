import type { CatalogSnapshot } from "../../../../shared/catalog.ts";
export interface Report extends CatalogSnapshot {
  images: string[];
}
export const slug = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
export const priceKey = (option: string, count = 0) =>
  JSON.stringify([option, count]);
export const moneyInput = (text: string) =>
  text.trim() === "" ? NaN : Number(text.replace(",", "."));
