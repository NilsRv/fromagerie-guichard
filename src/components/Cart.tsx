import type { CartLine } from "../../shared/domain/types";
import type { SetCart } from "../types";
import {
  lineUnitPrice,
  selectionTotal,
  selectionName,
  cartLineKey,
  hasUnpricedExtra,
  accompanimentLabels,
  selectionFormat,
  lineTotal,
  sameCartLine,
} from "../../shared/domain/customization";
import { MAX_QUANTITY } from "../../shared/domain/constants";
import {
  changeCartComment,
  changeCartQuantity,
} from "../../shared/domain/cart";
import { useEffect, useId, useRef, useState } from "react";
import { X, Plus, Minus, Pencil, Trash2 } from "lucide-react";
import { getProduct, formatPrice, lineAvailable } from "../../shared/catalog";
import { CartNotesPopover } from "./CartNotesPopover";
import { MealHelp } from "./MealHelp";
import { Dialog } from "./Dialog";
import { Photo, useNavigate } from "./ui";
export function Cart({
  cart,
  setCart,
  onClose,
  recentItems = [],
}: {
  cart: CartLine[];
  setCart: SetCart;
  onClose: () => void;
  recentItems?: CartLine[];
}) {
  const navigate = useNavigate();
  const announcementId = useId();
  const [editing, setEditing] = useState<{
    anchor: HTMLButtonElement;
    index: number;
    value: string;
  } | null>(null);
  const [closing, setClosing] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!recentItems.length) return;
    const frame = requestAnimationFrame(() => {
      const container = list.current;
      const line = container?.querySelector('[data-recent="true"]');
      if (!container || !line) return;
      container.scrollTop +=
        line.getBoundingClientRect().top -
        container.getBoundingClientRect().top -
        16;
    });
    return () => cancelAnimationFrame(frame);
  }, [recentItems]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);
  function close(afterClose?: unknown) {
    if (closeTimer.current) return;
    setEditing(null);
    const finish = () => {
      onClose();
      if (typeof afterClose === "function") afterClose();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finish();
      return;
    }
    setClosing(true);
    closeTimer.current = setTimeout(finish, 250);
  }

  const total = cart.reduce((a, c) => a + c.quantity, 0);
  const lines = cart.map((x) => ({
    ...x,
    product: getProduct(x.id),
  }));
  const pricedTotal = selectionTotal(cart);
  const unavailable = cart.some((line) => !lineAvailable(line));
  const hasUnpriced = lines.some(
    (x) => lineUnitPrice(x) === undefined || hasUnpricedExtra(x),
  );
  const canSaveNotes = Boolean(
    editing && changeCartComment(cart, editing.index, editing.value) !== cart,
  );
  function change(i: number, d: number) {
    const removing = d < 0 && cart[i]?.quantity === 1;
    if (removing) setEditing(null);
    setCart((current) => changeCartQuantity(current, i, d));
    if (removing) {
      requestAnimationFrame(() => {
        const remaining = list.current?.querySelectorAll<HTMLButtonElement>(
          "[data-cart-decrease]",
        );
        (
          remaining?.[Math.min(i, remaining.length - 1)] ?? closeButton.current
        )?.focus({ preventScroll: true });
      });
    }
  }
  return (
    <Dialog
      label="Votre panier"
      describedBy={recentItems.length ? announcementId : undefined}
      onClose={close}
      className={`cart-dialog${closing ? " is-closing" : ""}${cart.length ? " is-selection" : ""}`}
    >
      <div className="cart-head">
        <h2>
          votre <em>panier</em>
          {total > 0 && (
            <sup aria-label={`${total} article${total > 1 ? "s" : ""}`}>
              {total}
            </sup>
          )}
        </h2>

        <button
          ref={closeButton}
          className="cart-close"
          onClick={close}
          aria-label="Fermer le panier"
        >
          <span>
            <X aria-hidden="true" />
          </span>
        </button>
      </div>
      {!cart.length ? (
        <div className="empty-cart">
          <h3>Votre panier est vide</h3>
          <button
            className="button"
            onClick={() => close(() => navigate("/plateaux"))}
          >
            Découvrir les plateaux{" "}
          </button>
        </div>
      ) : (
        <>
          <div className="cart-lines" ref={list}>
            <span
              id={announcementId}
              className="cart-add-announcement"
              role="status"
              aria-live="polite"
            >
              {recentItems.length > 0 &&
                (recentItems.length === 1
                  ? `Ajouté au panier : ${selectionName(recentItems[0])}.`
                  : "Votre sélection a été ajoutée au panier.")}
            </span>
            {lines.map((x, i) => (
              <div
                className="cart-line"
                data-recent={
                  recentItems.some((item) => sameCartLine(x, item)) || undefined
                }
                key={cartLineKey(x)}
              >
                <Photo
                  name={x.product?.image ?? ""}
                  alt={selectionName(x)}
                  sizes="(max-width: 750px) 64px, 88px"
                  loading="eager"
                />
                <div className="cart-line-content">
                  <div className="cart-line-heading">
                    <h3>{selectionName(x)}</h3>
                    <span className="cart-line-price">
                      {lineUnitPrice(x) !== undefined
                        ? formatPrice(lineTotal(x) ?? 0)
                        : "À confirmer"}
                    </span>
                  </div>
                  <CartDetails line={x} />
                  {x.id === "plateau" && (
                    <button
                      className={`cart-note-link${x.customization?.comment?.trim() ? " has-note" : ""}`}
                      type="button"
                      aria-haspopup="dialog"
                      aria-expanded={editing?.index === i}
                      title={
                        x.customization?.comment
                          ? "Modifier les précisions"
                          : "Ajouter des précisions"
                      }
                      aria-label={`${x.customization?.comment ? "Modifier les" : "Ajouter des"} précisions pour ${x.product?.name ?? x.id}`}
                      onClick={(event) =>
                        setEditing({
                          anchor: event.currentTarget,
                          index: i,
                          value: x.customization?.comment || "",
                        })
                      }
                    >
                      <span className="cart-note-preview">
                        {x.customization?.comment
                          ?.trim()
                          .replace(/\s+/g, " ") || "Ajouter une précision"}
                      </span>
                      <Pencil size={15} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  )}

                  <div className="cart-line-actions">
                    <div className="quantity">
                      <button
                        type="button"
                        data-cart-decrease
                        onClick={() => change(i, -1)}
                        aria-label={`${x.quantity === 1 ? "Retirer" : "Réduire"} ${x.product?.name ?? x.id}`}
                      >
                        {x.quantity === 1 ? (
                          <Trash2
                            size={14}
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        ) : (
                          <Minus size={14} aria-hidden="true" />
                        )}
                      </button>
                      <span>{x.quantity}</span>
                      <button
                        disabled={x.quantity >= MAX_QUANTITY}
                        onClick={() => change(i, 1)}
                        aria-label={`Augmenter ${x.product?.name ?? x.id}`}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
          <div className="cart-bottom">
            <div className="cart-total">
              <span>
                {hasUnpriced && pricedTotal ? "Sous-total connu" : "Total"}
              </span>
              <span>
                {pricedTotal ? formatPrice(pricedTotal) : "À confirmer"}
              </span>
            </div>
            {hasUnpriced && pricedTotal > 0 && (
              <p>Produits et suppléments non chiffrés à confirmer.</p>
            )}
            {unavailable && (
              <p role="status">
                Un article ou un accompagnement est indisponible. Ajustez votre
                sélection avant de continuer.
              </p>
            )}
            <button
              disabled={unavailable}
              className="button"
              onClick={() => close(() => navigate("/commande"))}
            >
              Préparer mon retrait{" "}
            </button>
          </div>
        </>
      )}
      {editing && (
        <CartNotesPopover
          anchor={editing.anchor}
          value={editing.value}
          canSave={canSaveNotes}
          onChange={(value) =>
            setEditing((current) => (current ? { ...current, value } : null))
          }
          onDismiss={() => setEditing(null)}
          onSave={() => {
            setCart((current) =>
              changeCartComment(current, editing.index, editing.value),
            );
            setEditing(null);
          }}
        />
      )}
    </Dialog>
  );
}

function CartDetails({ line }: { line: CartLine }) {
  const attributes = selectionFormat(line);
  const extras = accompanimentLabels(line);
  return (
    <div className="cart-details">
      <p className="cart-line-format" title={attributes}>
        {attributes}
      </p>
      {extras.length > 0 && (
        <MealHelp label="Détails de cet article">
          <span>
            <strong>pour accompagner</strong>
            <span>{extras.join(", ")}</span>
          </span>
        </MealHelp>
      )}
    </div>
  );
}
