import { Plus } from "lucide-react";

export function PurchaseActions({ disabled = false }) {
  return (
    <div className="purchase-actions">
      <button
        className="plateau-add"
        type="submit"
        disabled={disabled}
        onClick={(event) => event.currentTarget.focus({ preventScroll: true })}
      >
        Ajouter au panier
        <Plus size={20} aria-hidden="true" />
      </button>
    </div>
  );
}
