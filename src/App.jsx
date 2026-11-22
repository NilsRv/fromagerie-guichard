import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { getProduct } from "./catalog";
import { collectionPaths, seasonalProducts } from "./routes";
import { useShopNavigation } from "./hooks/useShopNavigation";
import { usePageMetadata } from "./hooks/usePageMetadata";
import { useCart } from "./hooks/useCart";
import { Header } from "./components/Header";
import Footer from "./components/Footer";
import Home from "./pages/Home";
import { Cart } from "./components/Cart";
import { CartToast } from "./components/CartToast";
import { DottedLink, NavigationProvider } from "./components/ui";
import { Catalog, About, Contact, Info } from "./pages/Pages";
import { SeasonalPage } from "./pages/Seasonal";
import { PlateauPage } from "./pages/Plateau";
import { ProductPage } from "./pages/Commerce";
const CheckoutPage = lazy(() => import("./pages/Checkout"));
const Admin = lazy(() => import("./pages/Admin"));
export default function App() {
  const { path, navigate } = useShopNavigation();
  const { cart, setCart, add: addItem, addMany: addItems } = useCart();
  const [cartOpen, setCartOpen] = useState(false);
  const [recentItems, setRecentItems] = useState([]);
  const [cartNotice, setCartNotice] = useState(null);
  const noticeId = useRef(0);
  const add = useCallback(
    (product, option, quantity = 1, customization) => {
      addItem(product, option, quantity, customization);
      const items = [{ id: product.id, option, quantity, customization }];
      setRecentItems(items);
      setCartNotice({ id: ++noticeId.current, items, path });
    },
    [addItem, path],
  );
  const addMany = useCallback(
    (entries) => {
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
  const [checkoutDraft, setCheckoutDraft] = useState({});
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
    ? getProduct(path.slice("/produit/".length))
    : null;
  return (
    <NavigationProvider navigate={navigate}>
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <Header
        path={path}
        count={cart.reduce((a, c) => a + c.quantity, 0)}
        onCart={openCart}
      />
      <main id="main" key={path} tabIndex={-1}>
        {path === "/" ? (
          <Home />
        ) : path === "/plateaux" ? (
          <PlateauPage cart={cart} onAdd={add} onCart={openCart} />
        ) : seasonalProducts[path] ? (
          <SeasonalPage
            key={path}
            product={getProduct(seasonalProducts[path])}
            cart={cart}
            onAdd={add}
            onAddMany={addMany}
            onCart={openCart}
          />
        ) : selectedProduct ? (
          <ProductPage
            key={selectedProduct.id}
            product={selectedProduct}
            cart={cart}
            onAdd={add}
            onAddMany={addMany}
            onCart={openCart}
          />
        ) : collectionPaths.has(path) ? (
          <Catalog
            key={type}
            type={type}
            cart={cart}
            onAdd={add}
            onCart={openCart}
          />
        ) : path === "/a-propos" ? (
          <About />
        ) : path === "/contact" ? (
          <Contact />
        ) : path === "/informations" ? (
          <Info />
        ) : path === "/commande" ? (
          <Suspense
            fallback={
              <p className="page-pad" role="status">
                Chargement de votre commande…
              </p>
            }
          >
            <CheckoutPage
              cart={cart}
              setCart={setCart}
              draft={checkoutDraft}
              onDraftChange={setCheckoutDraft}
              onCart={openCart}
            />
          </Suspense>
        ) : path === "/gestion" ? (
          <Suspense
            fallback={
              <p className="page-pad" role="status">
                Chargement…
              </p>
            }
          >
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
    </NavigationProvider>
  );
}
