import type { PlateauType, Product } from "./domain/types.ts";
import { productPhotoNames } from "./product-photography.ts";

export const defaultPlateauTypes: PlateauType[] = [
  {
    id: "fin-de-repas",
    name: "Fin de repas",
    description: "Quelques coupes, le reste à découper à table.",
    accompaniments: false,
    extraIds: [],
    available: true,
    visible: true,
    priceAdjustment: 0,
  },
  {
    id: "dinatoire",
    name: "Dînatoire",
    description: "Tous les fromages sont prédécoupés, prêts à partager.",
    accompaniments: true,
    extraIds: ["charcuterie", "coing", "fruits"],
    available: true,
    visible: true,
    priceAdjustment: 0,
  },
];
export const defaultNoteSuggestions = ["Envie de ", "Sans ", "Allergie à "];
export const plateauTypes = (product?: Product, extraIds?: string[]) =>
  product?.plateauTypes ??
  defaultPlateauTypes.map((type) =>
    type.accompaniments && extraIds ? { ...type, extraIds } : type,
  );
export const optionLabel = (product: Product, option: string) =>
  product.optionLabels?.[option] ?? option;
export const visibleOptions = (product: Product) =>
  product.options.filter((option) => !product.hiddenOptions?.includes(option));
const previousProductImages: Record<string, string> = {
  plateau: "plateau1.webp",
  raclette: "comptoir.webp",
  fondue: "fromage-enavant.webp",
};
export const productPhotos = (product: Product) => {
  if (product.photos) return product.photos;
  const defaults = productPhotoNames(product.id);
  if (
    defaults &&
    (product.image === previousProductImages[product.id] ||
      product.image === defaults[0])
  )
    return defaults;
  return [
    ...new Set(
      product.id === "plateau"
        ? [product.image, "fromages1.webp", "plateau2.webp"]
        : [product.image],
    ),
  ];
};

export const visiblePeopleOptions = (product: Product) =>
  (product.peopleOptions ?? []).filter(
    (count) => !product.hiddenPeopleOptions?.includes(count),
  );
