import type { Customization, Product } from "../../shared/domain/types";
import { getCatalogSnapshot } from "../../shared/catalog";
import { hasUnpricedExtra } from "../../shared/domain/customization";
import { plateauTypes } from "../../shared/plateau";

export function ExtraPriceNote({
  product,
  customization,
}: {
  product: Product;
  customization: Customization;
}) {
  const type =
    product.id === "plateau"
      ? plateauTypes(product).find((type) => type.id === customization.occasion)
      : undefined;
  const offered = getCatalogSnapshot().extras.some(
    (extra) =>
      extra.compatibleProducts.includes(product.id) &&
      extra.price === undefined &&
      (!type ||
        (type.accompaniments &&
          (!product.plateauTypes || type.extraIds.includes(extra.id)))),
  );
  if (!offered) return null;
  const selected = hasUnpricedExtra({ customization });
  return (
    <p
      className="meal-price-note"
      data-inactive={!selected || undefined}
      aria-hidden={!selected}
    >
      Supplément charcuterie en plus, à confirmer par la boutique.
    </p>
  );
}
