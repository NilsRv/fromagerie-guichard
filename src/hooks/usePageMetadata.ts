import { useEffect, useRef } from "react";
import { getProduct } from "../../shared/catalog";
import { navigationLinks as links } from "../../shared/routes";

const routeTitles: Record<string, string> = {
  "/informations": "Informations & confidentialité",
  "/gestion": "Espace boutique",
  "/commande": "Votre commande",
  "/votre-choix": "Votre choix",
};
export function usePageMetadata(path: string) {
  const previousPath = useRef(path);
  useEffect(() => {
    if (previousPath.current !== path) {
      const heading = document.querySelector<HTMLElement>("#main h1");
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      previousPath.current = path;
    }
    const routeProduct = path.startsWith("/produit/")
      ? getProduct(path.slice("/produit/".length))
      : undefined;
    const name =
      routeProduct?.name ||
      links.find(([to]) => to === path)?.[1] ||
      routeTitles[path];
    document.title = name
      ? `${name} — Fromagerie Guichard, Cachan`
      : path === "/"
        ? "Fromagerie Guichard — Fromages & plateaux à Cachan"
        : "Page introuvable — Fromagerie Guichard";
    const descriptions: Record<string, string> = {
      "/": "Fromagerie Guichard à Cachan. Fromages à la coupe, plateaux à partager et épicerie. Retrouvez-nous au 18 rue Guichard.",
      "/plateaux":
        "Choisissez un plateau de fromages à partager, de 4 à 12 personnes, à partir de 35 €. Retrait à la Fromagerie Guichard à Cachan.",
      "/raclettes":
        "Composez votre raclette et ajoutez de la charcuterie. Retrait à la Fromagerie Guichard à Cachan.",
      "/fondues":
        "Choisissez votre fondue et vos accompagnements. Retrait à la Fromagerie Guichard à Cachan.",
      "/autres-produits":
        "Pâte de coing, pâtes de fruits et crèmerie : les accompagnements de la Fromagerie Guichard à Cachan.",
      "/a-propos":
        "Découvrez la Fromagerie Guichard, une fromagerie de quartier au 18 rue Guichard à Cachan.",
      "/contact":
        "Retrouvez la Fromagerie Guichard au 18 rue Guichard, 94230 Cachan. Itinéraire, horaires sur Google et téléphone : 01 46 64 26 10.",
      "/informations":
        "Informations sur les demandes de retrait, les données personnelles et le contact de la Fromagerie Guichard.",
    };
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute(
        "content",
        routeProduct
          ? `${routeProduct.name} à la Fromagerie Guichard à Cachan. ${routeProduct.detail}`
          : descriptions[path] || "Fromagerie Guichard, Cachan.",
      );
  }, [path]);
}
