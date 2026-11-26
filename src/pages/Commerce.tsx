import { productPhotos } from "../../shared/plateau";
import type { CartLine, Product } from "../../shared/domain/types";
import type { AddToCart, PurchaseProps } from "../types";
import { ProductPurchaseForm } from "../components/ProductPurchaseForm";
import { ProductInformation } from "../components/ProductInformation";
import { addCartItem } from "../../shared/domain/cart";
import { useRef, useState } from "react";
import { ShoppingBasket } from "lucide-react";
import { Link, Photo } from "../components/ui";
import { products, formatPrice, productAvailable } from "../../shared/catalog";
import { QuickShop } from "../components/QuickShop";
import { ProductGallery } from "../components/ProductGallery";

type CatalogProps = { cart: CartLine[]; onAdd: AddToCart; onCart: () => void };

function CatalogCard({
  product: p,
  cart,
  onAdd,
  onCart,
  onQuickShop,
}: CatalogProps & {
  product: Product;
  onQuickShop: (product: Product, source: HTMLButtonElement) => void;
}) {
  const cut = Boolean(p.pricePerKg);
  const available = cut
    ? p.options.some((option) => productAvailable(p, option))
    : productAvailable(p, p.options[0]);
  const atLimit = !cut && addCartItem(cart, p, p.options[0]) === cart;
  return (
    <article className="selection-product">
      <div className="catalog-product-media">
        <Link
          to={`/produit/${p.id}`}
          className="catalog-product-photo product-card"
          aria-label={`Découvrir ${p.name}`}
        >
          <Photo name={p.image} alt={p.name} />
        </Link>
        <div className="catalog-quick-action">
          <button
            type="button"
            className="catalog-card-action"
            disabled={!available}
            aria-haspopup={cut && available ? "dialog" : undefined}
            aria-label={
              cut
                ? `Achat rapide : ${p.name}`
                : atLimit
                  ? `Voir le panier pour ${p.name}`
                  : `Ajouter ${p.name} au panier`
            }
            onClick={(e) => {
              if (cut) onQuickShop(p, e.currentTarget);
              else {
                if (atLimit) onCart();
                else onAdd(p, p.options[0]);
              }
            }}
          >
            {!available
              ? "Indisponible"
              : cut
                ? "Choisir le poids"
                : atLimit
                  ? "Voir le panier"
                  : "Ajouter au panier"}
            <ShoppingBasket size={16} />
          </button>
        </div>
      </div>
      <div className="selection-product-heading">
        <h2>
          <Link to={`/produit/${p.id}`}>{p.name}</Link>
        </h2>
        <span className="catalog-product-price">
          {formatPrice(p.pricePerKg ?? p.prices?.[p.options[0]] ?? 0)}
          {p.pricePerKg ? <small>/kg</small> : null}
        </span>
      </div>
      <p>{p.usage}</p>
    </article>
  );
}
export function ProductList({
  items,
  cart,
  onAdd,
  onCart,
}: CatalogProps & { items: Product[] }) {
  const [quickProduct, setQuickProduct] = useState<Product | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <div className="selection-grid">
        {items.map((p) => (
          <CatalogCard
            key={p.id}
            product={p}
            cart={cart}
            onAdd={onAdd}
            onCart={onCart}
            onQuickShop={(product, source) => {
              trigger.current = source;
              setQuickProduct(product);
            }}
          />
        ))}
      </div>
      {quickProduct && (
        <QuickShop
          key={quickProduct.id}
          product={quickProduct}
          trigger={trigger.current}
          cart={cart}
          onAdd={onAdd}
          onClose={() => setQuickProduct(null)}
        />
      )}
    </>
  );
}
export function ProductPage({
  product: p,
  cart,
  onAdd,
  onAddMany,
}: PurchaseProps) {
  const siblings = products.filter(
    (item) =>
      item.category === p.category && item.id !== p.id && item.active !== false,
  );
  return (
    <div className="product-page plateau-page">
      <section
        className="plateau-order page-pad"
        aria-labelledby="product-title"
      >
        <div className="plateau-layout">
          <ProductGallery
            key={productPhotos(p).join("|")}
            photos={productPhotos(p).map((name, index) => ({
              name,
              label: `${p.name} · photo ${index + 1}`,
            }))}
          />
          <div className="plateau-details">
            <h1 id="product-title">
              <em>{p.name}</em>
            </h1>
            <p className="plateau-description">{p.description}</p>
            <ProductPurchaseForm
              onAddMany={onAddMany}
              product={p}
              cart={cart}
              onAdd={onAdd}
            />
            <ProductInformation product={p} />
          </div>
        </div>
      </section>
      <nav
        className="plateau-more page-pad"
        aria-label="Poursuivre votre sélection"
      >
        <span>Au comptoir aussi</span>
        {siblings.map((item) => (
          <Link to={`/produit/${item.id}`} key={item.id}>
            {item.name}
          </Link>
        ))}
        <Link
          to={`/${p.category}`}
          className="product-back"
          onClick={(e) => {
            if (
              !e.metaKey &&
              !e.ctrlKey &&
              !e.shiftKey &&
              !e.altKey &&
              e.button === 0 &&
              history.state?.from === `/${p.category}`
            ) {
              e.preventDefault();
              history.back();
            }
          }}
        >
          Toute la sélection
        </Link>
      </nav>
    </div>
  );
}
