import { productPhotos } from "../../shared/plateau";
import type { PurchaseProps } from "../types";
import { ProductPurchaseForm } from "../components/ProductPurchaseForm";
import { ProductInformation } from "../components/ProductInformation";
import { ProductGallery } from "../components/ProductGallery";
import { Link } from "../components/ui";

export function SeasonalPage({
  product,
  cart,
  onAdd,
  onAddMany,
}: PurchaseProps) {
  const raclette = product.id === "raclette";
  return (
    <div className="plateau-page seasonal-page">
      <section
        className="plateau-order page-pad"
        aria-labelledby="seasonal-title"
      >
        <div className="plateau-layout">
          <ProductGallery
            key={productPhotos(product).join("|")}
            photos={productPhotos(product).map((name, index) => ({
              name,
              label: `${product.name} · photo ${index + 1}`,
            }))}
          />
          <div className="plateau-details">
            <h1 id="seasonal-title">
              les <em>{raclette ? "raclettes" : "fondues"}</em>
            </h1>
            <ProductPurchaseForm
              onAddMany={onAddMany}
              product={product}
              cart={cart}
              onAdd={onAdd}
            />
            <ProductInformation product={product} />
          </div>
        </div>
      </section>
      <nav
        className="plateau-more page-pad"
        aria-label="Poursuivre votre sélection"
      >
        <span>À partager aussi</span>
        <Link to={raclette ? "/fondues" : "/raclettes"}>
          {raclette ? "Les fondues" : "Les raclettes"}
        </Link>
        <Link to="/plateaux">Les plateaux</Link>
        <Link to="/autres-produits">L’épicerie</Link>
      </nav>
    </div>
  );
}
