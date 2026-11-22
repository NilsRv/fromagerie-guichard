import { useEffect, useRef, useState } from "react";
import { Checkout } from "../Checkout";
import { Receipt } from "../components/Receipt";
import { OrderSummary } from "../components/OrderSummary";
import { DottedLink, useNavigate } from "../components/ui";
export default function CheckoutPage({
  cart,
  setCart,
  draft,
  onDraftChange,
  onCart,
}) {
  const [receipt, setReceipt] = useState(null);
  const heading = useRef(null);
  const navigate = useNavigate();
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [receipt]);
  return (
    <section className="checkout-page page-pad">
      <h1 className="checkout-accessible-title" ref={heading} tabIndex={-1}>
        {receipt ? "Votre confirmation" : "Votre commande"}
      </h1>
      {receipt ? (
        <div className="checkout-layout checkout-confirmation">
          <Receipt receipt={receipt} onClose={() => navigate("/plateaux")} />
          <OrderSummary cart={receipt.items} payment={receipt.payment} />
        </div>
      ) : cart.length ? (
        <Checkout
          cart={cart}
          draft={draft}
          onDraftChange={onDraftChange}
          onBack={onCart}
          onSubmitted={(result) => {
            setReceipt(result);
            setCart([]);
            onDraftChange({});
            window.scrollTo({ top: 0, behavior: "instant" });
          }}
        />
      ) : (
        <div className="checkout-empty">
          <h2>Votre panier est vide</h2>
          <DottedLink to="/plateaux">Choisir mon plateau</DottedLink>
        </div>
      )}
    </section>
  );
}
