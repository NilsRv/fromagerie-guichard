import { productPhotography } from "../../shared/product-photography.ts";

export const catalogImageNames = [
  ...Object.values(productPhotography)
    .flat()
    .map((photo) => photo.name),
  "autres.webp",
  "boutique-interieur.webp",
  "comptoir.webp",
  "comptoir2.webp",
  "comptoir7.webp",
  "devanture.webp",
  "employe.webp",
  "fromage-enavant.webp",
  "fromages1.webp",
  "fromages2.webp",
  "fromages4.webp",
  "hero-fromages-v3.webp",
  "pate-de-coing.webp",
  "pates-de-fruits.webp",
  "plateau1.webp",
  "plateau2.webp",
  "vitrine-exterieur2.webp",
];
export const uploadedImagePattern = /^\/api\/catalog\/images\/[a-f0-9]{64}$/;
