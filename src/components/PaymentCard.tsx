import { useState } from "react";
import { CheckoutFieldError } from "./CheckoutFieldError";
import { CreditCard } from "lucide-react";
import type { useCheckoutValidation } from "../hooks/useCheckoutValidation";

// Presentation only: card values stay in this component and are never submitted.
export function PaymentCard({
  validation,
}: {
  validation: ReturnType<typeof useCheckoutValidation>;
}) {
  const [card, setCard] = useState({ number: "", expiry: "", cvc: "" });
  function update(field: keyof typeof card, value: string) {
    const digits = value.replace(/\D/g, "");
    const formatted =
      field === "number"
        ? digits.slice(0, 19).replace(/(.{4})(?=.)/g, "$1 ")
        : field === "expiry"
          ? digits.slice(0, 4).replace(/^(\d{2})(\d+)/, "$1 / $2")
          : digits.slice(0, 4);
    setCard((current) => ({ ...current, [field]: formatted }));
  }
  return (
    <div className="payment-card">
      <div className="payment-card-heading">
        <span>carte bancaire</span>
        <CreditCard size={24} strokeWidth={1.3} aria-hidden="true" />
      </div>
      <label htmlFor="card-number">numéro de carte</label>
      <input
        id="card-number"
        {...validation.field("card-number")}
        inputMode="numeric"
        autoComplete="off"
        placeholder="1234 5678 9012 3456"
        maxLength={23}
        value={card.number}
        onChange={(event) => update("number", event.target.value)}
      />
      <CheckoutFieldError
        id="card-number"
        error={validation.errors["card-number"]}
      />
      <div className="checkout-field-pair">
        <div>
          <label htmlFor="card-expiry">expiration</label>
          <input
            id="card-expiry"
            {...validation.field("card-expiry")}
            inputMode="numeric"
            autoComplete="off"
            placeholder="MM / AA"
            maxLength={7}
            value={card.expiry}
            onChange={(event) => update("expiry", event.target.value)}
          />
          <CheckoutFieldError
            id="card-expiry"
            error={validation.errors["card-expiry"]}
          />
        </div>
        <div>
          <label htmlFor="card-cvc">cryptogramme</label>
          <input
            id="card-cvc"
            {...validation.field("card-cvc")}
            type="password"
            inputMode="numeric"
            autoComplete="off"
            placeholder="•••"
            maxLength={4}
            value={card.cvc}
            onChange={(event) => update("cvc", event.target.value)}
          />
          <CheckoutFieldError
            id="card-cvc"
            error={validation.errors["card-cvc"]}
          />
        </div>
      </div>
    </div>
  );
}
