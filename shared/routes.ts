import { plateauProductPaths } from "./catalog.ts";
export const navigationLinks: [string, string][] = [
  ["/plateaux", "Plateaux"],
  ["/raclettes", "Raclettes"],
  ["/fondues", "Fondues"],
  ["/autres-produits", "Épicerie"],
  ["/la-maison", "La maison"],
];
export const routeRedirects: Record<string, string> = {
  "/a-propos": "/la-maison",
  "/contact": "/la-maison",
  "/fromages": "/raclettes",
  ...Object.fromEntries(plateauProductPaths.map((path) => [path, "/plateaux"])),
  "/produit/raclette": "/raclettes",
  "/produit/fondue": "/fondues",
};
export const seasonalProducts: Record<string, string> = {
  "/raclettes": "raclette",
  "/fondues": "fondue",
};
export function routeName() {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  const destination = routeRedirects[path];
  if (destination)
    history.replaceState(
      history.state,
      "",
      `${destination}${window.location.search}${window.location.hash}`,
    );
  return destination || path;
}

export const collectionPaths = new Set(["/autres-produits"]);
export const publicRoutes = new Set([
  "/",
  ...navigationLinks.map(([path]) => path),
  "/informations",
  "/gestion",
  "/commande",
  "/votre-choix",
]);
