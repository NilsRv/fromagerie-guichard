import { AdminNavigationProvider } from "./components/admin/AdminNavigation";
import type {
  CartLine,
  CartEntry,
  Customization,
  Product,
} from "../shared/domain/types";
import type { CheckoutDraft } from "./types";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  getProduct,
  products,
  subscribeCatalog,
  getCatalogError,
} from "../shared/catalog";
import { refreshCatalog, catalogStatusKey } from "./catalog-client";
import { collectionPaths, seasonalProducts } from "../shared/routes";
import { useShopNavigation } from "./hooks/useShopNavigation";
import { usePageMetadata } from "./hooks/usePageMetadata";
import { useCart } from "./hooks/useCart";
import { Header } from "./components/Header";
import { PageLoading } from "./components/PageLoading";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import { Cart } from "./components/Cart";
import { CartToast } from "./components/CartToast";
import { DottedLink, NavigationProvider } from "./components/ui";
import { Catalog, Info } from "./pages/Pages";
import { Maison } from "./pages/Maison";
import { SeasonalPage } from "./pages/Seasonal";
import { PlateauPage } from "./pages/Plateau";
import { ProductPage } from "./pages/Commerce";
const CheckoutPage = lazy(() => import("./pages/Checkout"));
const ShortageChoice = lazy(() => import("./pages/ShortageChoice"));
const Admin = lazy(() => import("./pages/Admin"));
export default function App() {
  useSyncExternalStore(subscribeCatalog, catalogStatusKey, catalogStatusKey);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void refreshCatalog().catch(() => {});
    };
    const timer = setInterval(refresh, 60_000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  const { path, navigate } = useShopNavigation();
  const { cart, setCart, add: addItem, addMany: addItems } = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [recentItems, setRecentItems] = useState<CartLine[]>([]);
  const [cartNotice, setCartNotice] = useState<{
    id: number;
    items: CartLine[];
    path: string;
  } | null>(null);
  const noticeId = useRef(0);
  const add = useCallback(
    (
      product: Product,
      option: string,
      quantity = 1,
      customization?: Customization,
    ) => {
      addItem(product, option, quantity, customization);
      const items = [{ id: product.id, option, quantity, customization }];
      setRecentItems(items);
      setCartNotice({ id: ++noticeId.current, items, path });
    },
    [addItem, path],
  );
  const addMany = useCallback(
    (entries: CartEntry[]) => {
      addItems(entries);
      const items = entries.map(
        ({ product, option, quantity = 1, customization }) => ({
          id: product.id,
          option,
          quantity,
          customization,
        }),
      );
      setRecentItems(items);
      setCartNotice({ id: ++noticeId.current, items, path });
    },
    [addItems, path],
  );
  useEffect(() => {
    setCartNotice(null);
    setRecentItems([]);
  }, [path]);
  const [checkoutDraft, setCheckoutDraft] = useState<CheckoutDraft>({});
  const openCart = useCallback(() => {
    setCartNotice(null);
    setCartOpen(true);
  }, []);
  const dismissNotice = useCallback(() => {
    setCartNotice(null);
    setRecentItems([]);
  }, []);
  const closeCart = useCallback(() => {
    setCartOpen(false);
    setRecentItems([]);
  }, []);
  usePageMetadata(path);
  const type = path.slice(1);
  const selectedProduct = path.startsWith("/produit/")
    ? products.find(
        (p) => p.id === path.slice("/produit/".length) && p.active !== false,
      )
    : null;
  const seasonalProduct = getProduct(seasonalProducts[path]);
  return (
    <NavigationProvider navigate={navigate}>
      <AdminNavigationProvider>
        <a className="skip-link" href="#main">
          Aller au contenu
        </a>
        <Header
          path={path}
          count={cart.reduce((a, c) => a + c.quantity, 0)}
          onCart={openCart}
        />
        {getCatalogError() && (
          <p className="page-pad" role="alert">
            {getCatalogError()}{" "}
            <button
              type="button"
              className="text-link"
              onClick={() => void refreshCatalog().catch(() => {})}
            >
              Actualiser
            </button>
          </p>
        )}
        <main id="main" key={path} tabIndex={-1}>
          {path === "/" ? (
            <Home />
          ) : path === "/plateaux" ? (
            <PlateauPage cart={cart} onAdd={add} onAddMany={addMany} />
          ) : seasonalProduct ? (
            <SeasonalPage
              key={path}
              product={seasonalProduct}
              cart={cart}
              onAdd={add}
              onAddMany={addMany}
            />
          ) : selectedProduct ? (
            <ProductPage
              key={selectedProduct.id}
              product={selectedProduct}
              cart={cart}
              onAdd={add}
              onAddMany={addMany}
            />
          ) : collectionPaths.has(path) ? (
            <Catalog
              key={type}
              type={type}
              cart={cart}
              onAdd={add}
              onCart={openCart}
            />
          ) : path === "/la-maison" ? (
            <Maison />
          ) : path === "/informations" ? (
            <Info />
          ) : path === "/commande" ? (
            <Suspense
              fallback={<PageLoading label="Chargement de votre commande…" />}
            >
              <CheckoutPage
                cart={cart}
                setCart={setCart}
                draft={checkoutDraft}
                onDraftChange={setCheckoutDraft}
                onCart={openCart}
              />
            </Suspense>
          ) : path === "/votre-choix" ? (
            <Suspense fallback={<PageLoading />}>
              <ShortageChoice />
            </Suspense>
          ) : path === "/gestion" ? (
            <Suspense fallback={<PageLoading />}>
              <Admin />
            </Suspense>
          ) : (
            <section className="not-found page-pad">
              <span className="section-index">404 · PAGE INTROUVABLE</span>
              <h1>
                On se retrouve
                <br />
                au <em>comptoir ?</em>
              </h1>
              <p>Cette page n’existe pas ou a changé d’adresse.</p>
              <DottedLink to="/">Retour à l’accueil</DottedLink>
            </section>
          )}
        </main>
        <Footer />
        {cartNotice?.path === path && !cartOpen && (
          <CartToast
            key={cartNotice.id}
            items={cartNotice.items}
            onDismiss={dismissNotice}
            onCart={openCart}
          />
        )}
        {cartOpen && (
          <Cart
            cart={cart}
            setCart={setCart}
            onClose={closeCart}
            recentItems={recentItems}
          />
        )}
      </AdminNavigationProvider>
    </NavigationProvider>
  );
}
