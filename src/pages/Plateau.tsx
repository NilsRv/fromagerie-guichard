import { productPhotos } from "../../shared/plateau";
import type { PurchaseProps } from "../types";
import { ProductPurchaseForm } from "../components/ProductPurchaseForm";
import { ProductInformation } from "../components/ProductInformation";
import { ProductGallery } from "../components/ProductGallery";
import { Link } from "../components/ui";
import { getProduct } from "../../shared/catalog";
import { fieldPointerInteractions } from "../components/checkout/form-interactions";

export function PlateauPage({
  cart,
  onAdd,
  onAddMany,
}: Omit<PurchaseProps, "product">) {
  const plateau = getProduct("plateau");
  if (!plateau) return null;
  return (
    <div className="plateau-page" {...fieldPointerInteractions}>
      <section
        className="plateau-order page-pad"
        aria-labelledby="plateau-title"
      >
        <div className="plateau-layout">
          <ProductGallery
            key={productPhotos(plateau).join("|")}
            photos={productPhotos(plateau).map((name, index) => ({
              name,
              label:
                index === 0
                  ? plateau.name
                  : `Plateau de fromages · vue ${index + 1}`,
            }))}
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
