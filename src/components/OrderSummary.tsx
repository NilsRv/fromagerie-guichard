import type {
  CartLine,
  DiscountQuote,
  OrderLine,
  DemoPayment,
} from "../../shared/domain/types";
import type { useDiscount } from "../hooks/useDiscount";
import { useState } from "react";
import { getProduct, formatPrice } from "../../shared/catalog";
import {
  selectionName,
  cartLineKey,
  selectionTotal,
  lineTotal,
  orderLineTotal,
  selectionFormat,
  accompanimentLabels,
  hasUnpricedExtra,
} from "../../shared/domain/customization";
import { DiscountCode } from "./DiscountCode";
import { Photo } from "./ui";

type OrderSummaryProps = {
  onEdit?: () => void;
  discount?: ReturnType<typeof useDiscount>;
  disabled?: boolean;
} & (
  | { cart: CartLine[]; payment?: DiscountQuote | null; snapshot?: false }
  | { cart: OrderLine[]; payment: DemoPayment; snapshot: true }
);

export function OrderSummary({
  cart,
  payment,
  onEdit,
  discount: discountControl,
  disabled,
  snapshot,
}: OrderSummaryProps) {
  const [expanded, setExpanded] = useState(false);
  const count = cart.reduce((sum, line) => sum + line.quantity, 0);
  const subtotal = snapshot ? payment.subtotal : selectionTotal(cart);
  const linePrices = snapshot
    ? cart.map(orderLineTotal)
    : cart.map((line) => lineTotal(line));
  const discount = payment?.discount || 0;
  const credit = payment?.creditApplied || 0;
  const total = Math.max(0, payment?.total ?? subtotal - discount - credit);
  const unpriced = snapshot
    ? cart.some((line) => line.supplementToConfirm)
    : cart.some((line) => hasUnpricedExtra(line));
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
            <span>Modifier</span>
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
        {cart.map((line, index) => {
          const product = getProduct(line.id);
          const option = selectionFormat(line);
          const extras = (
            snapshot
              ? (line.customization?.extraLabels ?? [])
              : accompanimentLabels(line)
          ).join(", ");
          const price = linePrices[index];
          return (
            <article className="order-item" key={cartLineKey(line)}>
              <div className="order-item-photo">
                <Photo
                  name={product?.image ?? ""}
                  alt=""
                  sizes="(max-width: 750px) 48px, 64px"
                  loading="eager"
                />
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
