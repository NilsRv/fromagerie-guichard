import type { useDiscount } from "../hooks/useDiscount";
import { useId } from "react";
import { X } from "lucide-react";
import { formatPrice } from "../../shared/catalog";

export function DiscountCode({
  discount,
  disabled,
}: {
  discount: ReturnType<typeof useDiscount>;
  disabled?: boolean;
}) {
  const id = useId();
  const quote = discount.quote;
  return (
    <div className="discount-code" aria-busy={discount.loading}>
      {quote ? (
        <div className="discount-applied">
          <div>
            <span className="discount-code-token">{quote.code}</span>
            <span className="discount-code-kind">
              {quote.kind === "voucher" ? "bon d’achat" : "code promo"}
            </span>
          </div>
          <button
            type="button"
            className="discount-remove"
            aria-label="Retirer le code"
            disabled={disabled}
            onClick={() => {
              discount.remove();
              requestAnimationFrame(() =>
                document.getElementById(id)?.focus({ preventScroll: true }),
              );
            }}
          >
            <X size={15} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <>
          <label htmlFor={id}>code promo ou bon d’achat</label>
          <div className="discount-entry">
            <input
              id={id}
              data-discount-input
              value={discount.input}
              maxLength={40}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="Votre code"
              disabled={disabled || discount.loading}
              aria-invalid={Boolean(discount.error) || undefined}
              aria-describedby={discount.error ? `${id}-error` : undefined}
              onChange={(event) => discount.setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  event.stopPropagation();
                  discount.apply();
                }
              }}
            />
            <button
              type="button"
              className="discount-apply"
              disabled={disabled || discount.loading || !discount.input.trim()}
              onClick={discount.apply}
            >
              {discount.loading ? "Vérification…" : "Appliquer"}
            </button>
          </div>
        </>
      )}
      <div aria-live="polite">
        {discount.error && (
          <p id={`${id}-error`} className="field-error" role="alert">
            {discount.error}
          </p>
        )}
        {quote?.kind === "voucher" && (quote.balanceAfter ?? 0) > 0 && (
          <p className="discount-balance">
            Solde restant après cette commande :{" "}
            {formatPrice(quote.balanceAfter ?? 0)}
          </p>
        )}
      </div>
    </div>
  );
}
