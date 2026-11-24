import type { PurchaseProps } from "../types";
import { ProductPurchaseForm } from "../components/ProductPurchaseForm";
import { ProductInformation } from "../components/ProductInformation";
import { ProductGallery } from "../components/ProductGallery";
import { Link } from "../components/ui";
import { getProduct } from "../../shared/catalog";

export function PlateauPage({
  cart,
  onAdd,
  onAddMany,
}: Omit<PurchaseProps, "product">) {
  const plateau = getProduct("plateau");
  if (!plateau) return null;
  return (
    <div className="plateau-page">
      <section
        className="plateau-order page-pad"
        aria-labelledby="plateau-title"
      >
        <div className="plateau-layout">
          <ProductGallery
            photos={[
              { name: plateau.image, label: plateau.name },
              {
                name: "fromages1.webp",
                label: "Autre composition de la fromagerie",
              },
              {
                name: "plateau2.webp",
                label: "Détail d’un plateau de la fromagerie",
              },
            ]}
          />
          <div className="plateau-details">
            <h1 id="plateau-title">
              les <em>plateaux</em>
            </h1>
            <p className="plateau-description">
              {plateau.description ??
                "Un plateau composé selon les fromages du moment."}
            </p>
            <ProductPurchaseForm
              product={plateau}
              cart={cart}
              onAdd={onAdd}
              onAddMany={onAddMany}
            />
            <ProductInformation product={plateau} />
          </div>
        </div>
      </section>
      <nav
        className="plateau-more page-pad"
        aria-label="Compléter votre sélection"
      >
        <span>Et pour accompagner ?</span>
        <Link to="/autres-produits">L’épicerie</Link>
        <Link to="/raclettes">Les raclettes</Link>
        <Link to="/fondues">Les fondues</Link>
      </nav>
    </div>
  );
}
