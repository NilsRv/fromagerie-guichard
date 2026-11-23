import { useState } from "react";
import { getProduct, formatPrice } from "../../shared/catalog";
import {
  selectionName,
  selectionTotal,
  lineTotal,
  selectionFormat,
  accompanimentLabels,
  hasUnpricedExtra,
} from "../../shared/domain/customization";
import { DiscountCode } from "./DiscountCode";
import { Photo } from "./ui";

export function OrderSummary({
  cart,
  payment,
  onEdit,
  discount: discountControl,
  disabled,
}) {
  const [expanded, setExpanded] = useState(false);
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = selectionTotal(cart);
  const discount = payment?.discount || 0;
  const credit = payment?.creditApplied || 0;
  const total = Math.max(0, payment?.total ?? subtotal - discount - credit);
  const unpriced = cart.some((line) => hasUnpricedExtra(line));
  return (
    <aside
      className="order-summary"
      aria-label="Récapitulatif de la commande"
      data-expanded={expanded || undefined}
    >
      <div className="order-summary-heading">
        <h2>
          votre sélection <span>{count}</span>
        </h2>
        {onEdit && (
          <button
            type="button"
            className="order-edit"
            onClick={onEdit}
            disabled={disabled}
          >
            Modifier
          </button>
        )}
      </div>
      <button
        className="order-summary-toggle"
        type="button"
        aria-expanded={expanded}
        aria-controls="order-summary-lines"
        onClick={() => setExpanded((current) => !current)}
      >
        {expanded
          ? "Masquer les articles"
          : count === 1
            ? "Voir l’article"
            : `Voir les ${count} articles`}
      </button>
      <div
        className="order-summary-lines"
        id="order-summary-lines"
        data-lenis-prevent
        tabIndex={0}
        role="region"
        aria-label="Articles de la commande"
      >
        {cart.map((line) => {
          const product = getProduct(line.id);
          const option = selectionFormat(line);
          const extras = accompanimentLabels(line).join(", ");
          const price = lineTotal(line);
          return (
            <article
              className="order-item"
              key={line.id + line.option + JSON.stringify(line.customization)}
            >
              <div className="order-item-photo">
                <Photo name={product.image} alt="" loading="eager" />
                <span aria-label={`Quantité : ${line.quantity}`}>
                  {line.quantity}
                </span>
              </div>
              <div className="order-item-copy">
                <h3>{selectionName(line)}</h3>
                <p>{option}</p>
                {extras && <p>{extras}</p>}
                {line.customization?.comment && (
                  <p className="order-item-note">
                    {line.customization.comment}
                  </p>
                )}
              </div>
              <span className="order-item-price">
                {price === undefined ? "À confirmer" : formatPrice(price)}
              </span>
            </article>
          );
        })}
      </div>
      <div className="order-summary-footer">
        {discountControl && (
          <DiscountCode discount={discountControl} disabled={disabled} />
        )}
        <dl className="order-totals">
          <div>
            <dt>Sous-total</dt>
            <dd>{formatPrice(subtotal)}</dd>
          </div>
          {discount > 0 && (
            <div className="order-discount">
              <dt>Réduction</dt>
              <dd>− {formatPrice(discount)}</dd>
            </div>
          )}
          {credit > 0 && (
            <div className="order-credit">
              <dt>Bon d’achat</dt>
              <dd>− {formatPrice(credit)}</dd>
            </div>
          )}
          <div className="order-total">
            <dt>Total</dt>
            <dd>{formatPrice(total)}</dd>
          </div>
        </dl>
        {unpriced && (
          <p className="order-summary-hint">
            Charcuterie : supplément à confirmer avec la boutique.
          </p>
        )}
      </div>
    </aside>
  );
}
