import type { CatalogSnapshot } from "../../../../shared/catalog.ts";
import type { Product } from "../../../../shared/domain/types.ts";
import {
  plateauTypes,
  visibleOptions,
  visiblePeopleOptions,
} from "../../../../shared/plateau.ts";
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

export const catalogGroups = [
  { id: "plateau", label: "Plateaux", path: "/plateaux" },
  { id: "raclette", label: "Raclettes", path: "/raclettes" },
  { id: "fondue", label: "Fondues", path: "/fondues" },
  { id: "epicerie", label: "Epicerie", path: "/autres-produits" },
  { id: "extras", label: "Accompagnements", path: "" },
  { id: "other", label: "Hors sélection", path: "" },
] as const;
export type CatalogGroup = (typeof catalogGroups)[number]["id"];
export function productGroup(product: Product): CatalogGroup {
  if (
    product.id === "plateau" ||
    product.id === "raclette" ||
    product.id === "fondue"
  )
    return product.id;
  return product.category === "autres-produits" ? "epicerie" : "other";
}
export function productPath(product: Product) {
  return (
    catalogGroups.find((group) => group.id === product.id)?.path ||
    `/produit/${product.id}`
  );
}
export function productStatus(product: Product) {
  if (
    product.active === false ||
    !visibleOptions(product).length ||
    (product.peopleOptions && !visiblePeopleOptions(product).length)
  )
    return "Masqué";
  if (product.id === "plateau") {
    const types = plateauTypes(product).filter((type) => type.visible);
    const options = visibleOptions(product);
    if (!types.length || !options.length) return "Masqué";
    if (
      !types.some((type) => type.available) ||
      options.every((option) => product.unavailableOptions?.includes(option))
    )
      return "En rupture";
  }
  if (
    product.available === false ||
    visibleOptions(product).every(
      (option) =>
        product.unavailableOptions?.includes(option) ||
        (product.peopleOptions?.length &&
          visiblePeopleOptions(product).every((count) =>
            product.unavailablePeople?.[option]?.includes(count),
          )),
    )
  )
    return "En rupture";
  return "Disponible";
}
