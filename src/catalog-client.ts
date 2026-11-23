import {
  catalogRevision,
  getCatalogError,
  installCatalog,
  setCatalogError,
} from "../shared/catalog.ts";
let pending: Promise<void> | undefined;
export function refreshCatalog() {
  pending ??= (async () => {
    try {
      const response = await fetch("/api/catalog", {
        signal: AbortSignal.timeout(10_000),
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Catalogue indisponible.");
      const result = await response.json();
      if (
        !Number.isSafeInteger(result.revision) ||
        !Array.isArray(result.products) ||
        !Array.isArray(result.extras)
      )
        throw new Error("Catalogue invalide.");
      installCatalog(result);
    } catch (error) {
      setCatalogError(
        "Impossible de vérifier les prix et disponibilités. Réessayez dans un instant.",
      );
      throw error;
    } finally {
      pending = undefined;
    }
  })();
  return pending;
}
export const catalogStatusKey = () =>
  `${catalogRevision()}/${getCatalogError()}`;
