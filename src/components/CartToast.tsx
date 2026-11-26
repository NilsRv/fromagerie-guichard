import type { CartLine } from "../../shared/domain/types";
import {
  selectionFormat,
  selectionName,
} from "../../shared/domain/customization";
import { Toast } from "./Toast";
const focusCart = () =>
  document
    .querySelector<HTMLButtonElement>(".cart-button")
    ?.focus({ preventScroll: true });
export function CartToast({
  items,
  onDismiss,
  onCart,
}: {
  items: CartLine[];
  onDismiss: () => void;
  onCart: () => void;
}) {
  const first = items[0];
  const single = items.length === 1;
  const name = single ? selectionName(first) : "Votre sélection de raclette";
  const detail = single
    ? [first.quantity > 1 && `${first.quantity} ×`, selectionFormat(first)]
        .filter(Boolean)
        .join(" ")
    : items.map((item) => item.option.toLocaleLowerCase("fr-FR")).join(" · ");

  return (
    <Toast
      label="Ajouté au panier"
      title={name}
      detail={detail}
      onDismiss={onDismiss}
      restoreFocus={focusCart}
      action={
        <button
          type="button"
          className="cart-toast-link"
          onClick={() => {
            focusCart();
            onCart();
          }}
        >
          Voir le panier
        </button>
      }
    />
  );
}
