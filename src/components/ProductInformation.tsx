import type { Product } from "../../shared/domain/types";
import { AnimatedDetails } from "./AnimatedDetails";
import { MapLink } from "./MapLink";

export function ProductInformation({ product }: { product: Product }) {
  const plateau = product.id === "plateau";
  const options = product.options.filter(
    (option) => !product.hiddenOptions?.includes(option),
  );
  return (
    <div className="plateau-accordions">
      <AnimatedDetails title="Composition & allergènes">
        {plateau && (
          <p>
            Chaque plateau est composé à la boutique avec les fromages du
            moment. La sélection varie selon les disponibilités et vos envies :
            indiquez vos préférences lors de votre demande.
          </p>
        )}
        {product.id === "raclette" && (
          <p>
            Composez votre assortiment parmi nos variétés de raclette :{" "}
            {options
              .map((option) => option.toLocaleLowerCase("fr-FR"))
              .join(", ")}
            .
          </p>
        )}
        {product.id === "fondue" &&
          options.map((option) =>
            product.compositions?.[option] ? (
              <p key={option}>
                {option} : {product.compositions[option]}.
              </p>
            ) : null,
          )}
        <p>
          {product.allergens} En cas d’allergie, contactez-nous avant de
          commander pour vérifier les fromages et les accompagnements choisis.
        </p>
      </AnimatedDetails>
      <AnimatedDetails title="Votre retrait en boutique">
        <p>
          Choisissez votre jour et votre créneau de retrait au moment de la
          commande. Les créneaux proposés tiennent compte du temps de
          préparation.
        </p>
        <p>
          Retrouvez votre sélection au{" "}
          <MapLink className="product-address">
            <span>18 rue Guichard, à Cachan</span>
          </MapLink>
          .
        </p>
      </AnimatedDetails>
    </div>
  );
}
