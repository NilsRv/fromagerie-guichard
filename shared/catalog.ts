// Fromages et épicerie : tarifs fictifs de maquette.
import { plateauTypes } from "./plateau.ts";
import { productPhotoNames } from "./product-photography.ts";
import type { Product } from "./domain/types.ts";

export const seedProducts: Product[] = [
  {
    id: "raclette",
    category: "raclettes",
    name: "La raclette",
    description: "Choisissez vos fromages et le nombre de portions.",
    detail:
      "Fromages à raclette tranchés, par portions de 250 g. Nature, fumée, ail des ours, morbier ou 5 baies.",
    image: "product-raclettes-selection-v1.webp",
    photos: productPhotoNames("raclette"),
    options: ["Nature", "Fumée", "Ail des ours", "Morbier", "5 baies"],
    portionGrams: 250,
    prices: {
      Nature: 6.9,
      Fumée: 7.9,
      "Ail des ours": 8.9,
      Morbier: 6.9,
      "5 baies": 8,
    },
    allergens:
      "Lait. Composition de la charcuterie à vérifier avec la boutique.",
  },
  {
    id: "fondue",
    category: "fondues",
    name: "La fondue",
    description: "Choisissez votre fondue et le nombre de convives.",
    detail:
      "Mélange de fromages pour fondue. Composition, portions et tarif confirmés par la boutique.",
    image: "product-fondues-preparation-v1.webp",
    photos: productPhotoNames("fondue"),
    options: ["Savoyarde", "Suisse"],
    peopleOptions: [4, 6, 10],
    compositions: {
      Savoyarde: "Abondance, Beaufort, Comté fruité",
      Suisse: "Gruyère Suisse, Vacherin Fribourgeois",
    },
    weightLabels: { 4: "900 g", 6: "1,3 kg", 10: "2,2 kg" },
    pricesByPeople: {
      Savoyarde: { 4: 35, 6: 49, 10: 82 },
      Suisse: { 4: 38, 6: 54, 10: 90 },
    },
    allergens:
      "Lait. Composition du mélange et de la charcuterie à vérifier avec la boutique.",
  },
  {
    id: "plateau",
    category: "plateaux",
    name: "Le plateau de fromages",
    detail:
      "Un plateau composé à la boutique selon les fromages du moment, vos envies et le nombre de personnes. Composition et créneau confirmés par téléphone avant préparation.",
    image: "product-plateaux-composition-v1.webp",
    photos: productPhotoNames("plateau"),
    tag: "À partager",
    options: ["4/5 personnes", "6/8 personnes", "10/12 personnes"],
    prices: { "4/5 personnes": 35, "6/8 personnes": 60, "10/12 personnes": 80 },
    weightLabels: {
      "4/5 personnes": "Environ 600 g",
      "6/8 personnes": "1 kg",
      "10/12 personnes": "1,5 kg",
    },
    allergens:
      "Lait. Garnitures et autres allergènes à préciser avec la boutique.",
  },
  {
    id: "comte",
    usage: "À la coupe · Lait de vache",
    description:
      "Une pâte pressée cuite, à choisir à la coupe. Demandez au fromager l’affinage disponible au comptoir.",
    category: "fromages",
    name: "Comté",
    detail:
      "Une pâte pressée cuite à découvrir à la coupe. Affinage, quantité disponible et prix au kilo sont confirmés par votre fromager.",
    image: "vitrine-exterieur2.webp",
    tag: "Vache",
    options: ["250 g", "500 g", "1 kg"],
    pricePerKg: 32,
    prices: { "250 g": 8, "500 g": 16, "1 kg": 32 },
    allergens: "Lait.",
  },
  {
    id: "chevre",
    usage: "À la pièce · Lait de chèvre",
    description:
      "Frais, crémeux ou plus affinés. Indiquez ce que vous aimez, nous vous conseillerons parmi les chèvres du moment.",
    category: "fromages",
    name: "Les chèvres du comptoir",
    detail:
      "Frais, crémeux ou plus affinés : indiquez votre préférence, nous vous orienterons vers les chèvres disponibles au comptoir.",
    image: "comptoir2.webp",
    tag: "Chèvre",
    options: ["1 pièce", "2 pièces", "4 pièces"],
    prices: { "1 pièce": 6, "2 pièces": 12, "4 pièces": 24 },
    allergens: "Lait.",
  },
  {
    id: "tomme",
    usage: "À la coupe",
    description:
      "Une tommette corse à découvrir au comptoir. La boutique vous précise la sélection et vous conseille sur la portion.",
    category: "fromages",
    name: "Tommette corse",
    detail:
      "Une tommette à retrouver au comptoir. La boutique vous précisera la sélection disponible et vous conseillera sur la portion.",
    image: "fromages4.webp",
    tag: "À découvrir",
    options: ["250 g", "500 g"],
    pricePerKg: 40,
    prices: { "250 g": 10, "500 g": 20 },
    allergens: "Lait.",
  },
  {
    id: "coing",
    usage: "Avec le fromage",
    description:
      "Une touche fruitée à servir avec vos pâtes pressées. À ajouter à votre plateau ou à garder pour la prochaine dégustation.",
    category: "autres-produits",
    name: "Pâte de coing",
    detail:
      "Une touche fruitée pour accompagner les pâtes pressées et prolonger la dégustation. Format et prix à confirmer avec la boutique.",
    image: "pate-de-coing.webp",
    tag: "Epicerie",
    options: ["1 portion", "2 portions"],
    prices: { "1 portion": 5, "2 portions": 10 },
    allergens:
      "Composition et éventuelles traces à vérifier auprès de la boutique.",
  },
  {
    id: "fruits",
    usage: "Pour la touche sucrée",
    description:
      "Un assortiment de douceurs fruitées pour terminer le repas. Les parfums varient selon les disponibilités.",
    category: "autres-produits",
    name: "Pâtes de fruits",
    detail:
      "Des douceurs fruitées pour les petites faims ou pour finir le repas. Parfums et formats selon les disponibilités.",
    image: "pates-de-fruits.webp",
    tag: "Douceurs",
    options: ["1 assortiment", "2 assortiments"],
    prices: { "1 assortiment": 9, "2 assortiments": 18 },
    allergens:
      "Composition et éventuelles traces à vérifier auprès de la boutique.",
  },
  {
    id: "cremerie",
    usage: "Au quotidien",
    description:
      "Crème, fromage frais : précisez votre envie lors de la demande de retrait. La boutique vous confirme les produits disponibles.",
    category: "autres-produits",
    name: "Côté crèmerie",
    detail:
      "Une envie de crème ou de fromage frais ? Précisez votre souhait en commentaire et nous vous confirmerons les produits du jour.",
    image: "autres.webp",
    tag: "Crèmerie",
    options: ["1 produit", "2 produits"],
    prices: { "1 produit": 4, "2 produits": 8 },
    allergens: "Lait. Composition complète à vérifier selon le produit.",
  },
];
export interface Accompaniment {
  id: string;
  label: string;
  detail: string;
  price?: number;
  productId?: string;
  compatibleProducts: string[];
  available: boolean;
  enabled?: boolean;
}
export interface CatalogSnapshot {
  revision: number;
  products: Product[];
  extras: Accompaniment[];
}
export const seedExtras: Accompaniment[] = [
  {
    id: "charcuterie",
    label: "Charcuterie",
    detail: "Assortiment et supplément confirmés par la boutique",
    compatibleProducts: ["plateau", "raclette", "fondue"],
    available: true,
  },
  ...["coing", "fruits"].map((id) => {
    const product = seedProducts.find((p) => p.id === id)!;
    return {
      id,
      label: product.name,
      detail: product.options[0],
      price: product.prices![product.options[0]],
      productId: id,
      compatibleProducts: ["plateau"],
      available: true,
    };
  }),
];
export let products = seedProducts;
export let catalogExtras = seedExtras;
let revision = 0;
let catalogError = "";
let hydrated = false;
export const getCatalogError = () => catalogError;
export function setCatalogError(message: string) {
  catalogError = message;
  listeners.forEach((listener) => listener());
}
export function getCatalogSnapshot(): CatalogSnapshot {
  return { revision, products, extras: catalogExtras };
}
export function getProduct(
  id: string | undefined,
  catalog = getCatalogSnapshot(),
) {
  return catalog.products.find((product) => product.id === id);
}
export function productAvailable(
  product: Product | undefined,
  option?: string,
  people?: number,
) {
  return Boolean(
    (typeof window === "undefined" || !catalogError) &&
    product &&
    product.active !== false &&
    product.available !== false &&
    (!option ||
      (product.options.includes(option) &&
        !product.hiddenOptions?.includes(option) &&
        !product.unavailableOptions?.includes(option))) &&
    (people === undefined ||
      (product.peopleOptions?.includes(people) &&
        !product.hiddenPeopleOptions?.includes(people) &&
        (!option || !product.unavailablePeople?.[option]?.includes(people)))),
  );
}
export function lineAvailable(
  line: {
    id: string;
    option: string;
    customization?: { occasion?: string; people?: number; extras: string[] };
  },
  catalog = getCatalogSnapshot(),
) {
  return (
    productAvailable(
      getProduct(line.id, catalog),
      line.option,
      line.customization?.people,
    ) &&
    (line.id !== "plateau" ||
      plateauTypes(getProduct(line.id, catalog)).some(
        (type) =>
          type.id === (line.customization?.occasion ?? "fin-de-repas") &&
          type.available &&
          type.visible,
      )) &&
    !(line.customization?.extras ?? []).some(
      (id) => !catalog.extras.find((extra) => extra.id === id)?.available,
    )
  );
}
const listeners = new Set<() => void>();
export const subscribeCatalog = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
export const catalogRevision = () => revision;
// Browser hydration only. Server pricing always receives an explicit immutable snapshot.
export function installCatalog(snapshot: CatalogSnapshot) {
  if (typeof window === "undefined")
    throw new Error("Hydratation réservée au navigateur.");
  if (hydrated && snapshot.revision === revision && !catalogError) return;
  hydrated = true;
  catalogError = "";
  products = snapshot.products;
  catalogExtras = snapshot.extras;
  revision = snapshot.revision;
  listeners.forEach((listener) => listener());
}

export const googleUrl = "https://share.google/83ThgcITq5lAPjdMK";

export const legacyPlateauIds = [
  "plateau-apero",
  "plateau-table",
  "plateau-decouverte",
];
export const plateauProductPaths = ["plateau", ...legacyPlateauIds].map(
  (id) => `/produit/${id}`,
);

const integerPriceFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const decimalPriceFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
export const formatPrice = (value: number) =>
  (Number.isInteger(value)
    ? integerPriceFormatter
    : decimalPriceFormatter
  ).format(value);
export const legacyPlateauOptions: Record<string, string> = {
  "4 personnes": "4/5 personnes",
  "6 personnes": "6/8 personnes",
  "8 personnes": "6/8 personnes",
  "12 personnes": "10/12 personnes",
};
