import { AdminAccountMenu } from "./admin/AdminAccountMenu";
import { adminTabs, useAdminNavigation } from "./admin/AdminNavigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X, ShoppingBasket, ArrowLeft } from "lucide-react";
import { Link } from "./ui";
import { Wordmark } from "./Wordmark";
import { navigationLinks as links } from "../../shared/routes";
export function Header({
  path,
  count,
  onCart,
}: {
  path: string;
  count: number;
  onCart: () => void;
}) {
  const isAdmin = path === "/gestion";
  const { navigation: admin } = useAdminNavigation();
  const isCheckout = path === "/commande";
  const [menu, setMenu] = useState(false);
  const basket = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const footer = document.querySelector(".footer");
      if (!footer || !basket.current) return;
      const rect = basket.current.getBoundingClientRect();
      const footerRect = footer.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      basket.current.classList.toggle(
        "on-footer",
        footerRect.top <= center && footerRect.bottom > center,
      );
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    update();
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [path]);
  useEffect(() => setMenu(false), [path]);
  useEffect(() => {
    if (!menu) return;
    const mobile = window.matchMedia(
      "(max-width: 1100px), (max-width: 1400px) and (pointer: coarse)",
    );
    // Lock the viewport rather than creating a new scroll container around
    // the sticky header. A body overflow lock makes it jump after scrolling.
    const root = document.documentElement;
    const overflowY = root.style.overflowY;
    root.style.overflowY = "hidden";
    const resize = () => {
      if (!mobile.matches) setMenu(false);
    };
    const fn = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenu(false);
        document.querySelector<HTMLButtonElement>(".menu-toggle")?.focus();
      }
      if (e.key === "Tab") {
        const controls = [
          ...document.querySelectorAll<HTMLElement>(
            ".header .menu-toggle, .header .nav :is(a, button):not(:disabled), .admin-user-email, .floating-cart .cart-button",
          ),
        ].filter((element) => element.getClientRects().length);
        const first = controls[0],
          last = controls[controls.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    const outside = (e: PointerEvent) => {
      if (e.target instanceof Element && !e.target.closest(".header"))
        setMenu(false);
    };
    window.addEventListener("keydown", fn);
    mobile.addEventListener("change", resize);
    document.addEventListener("pointerdown", outside);
    return () => {
      window.removeEventListener("keydown", fn);
      mobile.removeEventListener("change", resize);
      document.removeEventListener("pointerdown", outside);
      root.style.overflowY = overflowY;
    };
  }, [menu]);
  return (
    <>
      <header
        className={
          isAdmin
            ? "header header-admin"
            : isCheckout
              ? "header header-checkout"
              : "header"
        }
      >
        {isCheckout && (
          <Link to="/plateaux" className="checkout-back">
            <ArrowLeft size={18} aria-hidden="true" />
            <span className="nav-label">Continuer mes achats</span>
          </Link>
        )}
        <Link
          to="/"
          className="brand"
          aria-label="Fromagerie Guichard, accueil"
        >
          <Wordmark />
        </Link>
        {!isCheckout && (!isAdmin || admin) && (
          <>
            <div className="header-actions">
              <button
                className="menu-toggle icon-button"
                aria-label={menu ? "Fermer le menu" : "Ouvrir le menu"}
                aria-expanded={menu}
                aria-controls="main-navigation"
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X /> : <Menu />}
              </button>
            </div>
            <nav
              data-lenis-prevent
              id="main-navigation"
              className={menu ? "nav open" : "nav"}
              aria-label={
                isAdmin ? "Gestion boutique" : "Navigation principale"
              }
              onClick={(e) => {
                if (e.target instanceof Element && e.target.closest("a"))
                  setMenu(false);
              }}
            >
              {isAdmin && admin
                ? adminTabs.map(([view, label]) => (
                    <button
                      key={view}
                      type="button"
                      aria-pressed={admin.view === view}
                      disabled={admin.locked && admin.view !== view}
                      onClick={() => {
                        admin.selectView(view);
                        setMenu(false);
                      }}
                    >
                      <span className="nav-label">{label}</span>
                    </button>
                  ))
                : links.map(([to, label]) => (
                    <Link
                      key={to}
                      to={to}
                      aria-current={path === to ? "page" : undefined}
                      aria-label={label}
                    >
                      <span className="nav-label">{label}</span>
                    </Link>
                  ))}
            </nav>
          </>
        )}
        {isAdmin && admin?.email && (
          <AdminAccountMenu email={admin.email} onSignOut={admin.signOut} />
        )}
      </header>
      {!isAdmin && (
        <div
          className={
            isCheckout ? "floating-cart checkout-cart" : "floating-cart"
          }
          ref={basket}
        >
          <button
            className="cart-button"
            onClick={() => {
              setMenu(false);
              onCart();
            }}
            aria-label={`Ouvrir le panier, ${count} article${count > 1 ? "s" : ""}`}
          >
            <ShoppingBasket size={21} />
            <span className="cart-word">Panier</span>
            <span className="cart-count">({count})</span>
          </button>
        </div>
      )}
    </>
  );
}
