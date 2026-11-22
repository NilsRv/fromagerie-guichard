import {
  lineUnitPrice,
  selectionTotal,
  selectionName,
  hasUnpricedExtra,
  accompaniments,
} from "../domain/customization";
import { MAX_QUANTITY } from "../domain/constants";
import { addCartItem, changeCartQuantity } from "../domain/cart";
import { useEffect, useRef, useState } from "react";
import { X, Plus, Minus, Pencil } from "lucide-react";
import { getProduct, formatPrice } from "../catalog";
import { CartNotesPopover } from "./CartNotesPopover";
import { MealHelp } from "./MealHelp";
import { Dialog } from "./Dialog";
import { Photo, useNavigate } from "./ui";
export function Cart({ cart, setCart, onClose }) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null);
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef(null);
  useEffect(() => () => clearTimeout(closeTimer.current), []);
  function close(afterClose) {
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
  const hasUnpriced = lines.some(
    (x) => lineUnitPrice(x) === undefined || hasUnpricedExtra(x),
  );
  const editedLine = editing && cart[editing.index];
  const remaining = editedLine
    ? cart.filter((_, i) => i !== editing.index)
    : [];
  const proposedCart = editedLine
    ? addCartItem(
        remaining,
        getProduct(editedLine.id),
        editedLine.option,
        editedLine.quantity,
        {
          occasion: "fin-de-repas",
          extras: [],
          ...editedLine.customization,
          comment: editing.value,
        },
      )
    : remaining;
  const canSaveNotes = proposedCart !== remaining;
  const updatedCart =
    canSaveNotes && proposedCart.length === cart.length
      ? cart.map((line, index) =>
          index === editing.index ? proposedCart.at(-1) : line,
        )
      : proposedCart;
  function change(i, d) {
    setCart((current) => changeCartQuantity(current, i, d));
  }
  return (
    <Dialog
      label="Votre panier"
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
          className="icon-button"
          onClick={close}
          aria-label="Fermer le panier"
        >
          <X />
        </button>
      </div>
      {!cart.length ? (
        <div className="empty-cart">
          <h3>Votre panier est vide</h3>
          <button
            className="button"
            onClick={() => {
              close();
              navigate("/plateaux");
            }}
          >
            Découvrir les plateaux{" "}
          </button>
        </div>
      ) : (
        <>
          <div className="cart-lines">
            {lines.map((x, i) => (
              <div
                className="cart-line"
                key={x.id + x.option + JSON.stringify(x.customization)}
              >
                <Photo
                  name={x.product.image}
                  alt={selectionName(x)}
                  loading="eager"
                />
                <div className="cart-line-content">
                  <div className="cart-line-heading">
                    <h3>{selectionName(x)}</h3>
                    <span className="cart-line-price">
                      {lineUnitPrice(x) !== undefined
                        ? formatPrice(
                            (Math.round(lineUnitPrice(x) * 100) * x.quantity) /
                              100,
                          )
                        : "À confirmer"}
                    </span>
                  </div>
                  <CartDetails
                    id={x.id}
                    option={x.option}
                    config={x.customization}
                  />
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
                      aria-label={`${x.customization?.comment ? "Modifier les" : "Ajouter des"} précisions pour ${x.product.name}`}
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
                    <button
                      className="remove-item"
                      onClick={() =>
                        setCart((current) => current.filter((_, n) => n !== i))
                      }
                      aria-label={`Retirer ${x.product.name}`}
                    >
                      Retirer
                    </button>
                    <div className="quantity">
                      <button
                        onClick={() => change(i, -1)}
                        aria-label={`Réduire ${x.product.name}`}
                      >
                        <Minus size={14} />
                      </button>
                      <span>{x.quantity}</span>
                      <button
                        disabled={x.quantity >= MAX_QUANTITY}
                        onClick={() => change(i, 1)}
                        aria-label={`Augmenter ${x.product.name}`}
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            <button className="clear-cart" onClick={() => setCart([])}>
              Vider le panier
            </button>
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
            <button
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
          onChange={(value) => setEditing((current) => ({ ...current, value }))}
          onDismiss={() => setEditing(null)}
          onSave={() => {
            setCart(updatedCart);
            setEditing(null);
          }}
        />
      )}
    </Dialog>
  );
}

function CartDetails({ id, option, config }) {
  const portions = config?.portions
    ? `${config.portions} portion${config.portions > 1 ? "s" : ""} · ${config.portions * getProduct("raclette").portionGrams} g`
    : config?.people
      ? `${config.people} personnes`
      : null;
  const attributes = [!["raclette", "fondue"].includes(id) && option, portions]
    .filter(Boolean)
    .join(" · ");
  return (
    <div className="cart-details">
      <p className="cart-line-format" title={attributes}>
        {attributes}
      </p>
      <CartDetailsHelp config={config} name="cet article" />
    </div>
  );
}
function CartDetailsHelp({ config, name }) {
  const extras = (config?.extras || [])
    .map((id) => accompaniments.find((item) => item.id === id)?.label)
    .filter(Boolean);
  return (
    <>
      {extras.length > 0 && (
        <MealHelp label={`Détails de ${name}`}>
          {extras.length > 0 && (
            <span>
              <strong>pour accompagner</strong>
              <span>{extras.join(", ")}</span>
            </span>
          )}
        </MealHelp>
      )}
    </>
  );
}
