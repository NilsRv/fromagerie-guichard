import type { CartLine } from "../../shared/domain/types";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import {
  selectionFormat,
  selectionName,
} from "../../shared/domain/customization";

const DURATION = 5000;
const EXIT_DURATION = 180;

export function CartToast({
  items,
  onDismiss,
  onCart,
}: {
  items: CartLine[];
  onDismiss: () => void;
  onCart: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const remaining = useRef(DURATION);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const paused = hovered || focused;
  const first = items[0];
  const single = items.length === 1;
  const name = single ? selectionName(first) : "Votre sélection de raclette";
  const detail = single
    ? [first.quantity > 1 && `${first.quantity} ×`, selectionFormat(first)]
        .filter(Boolean)
        .join(" ")
    : items.map((item) => item.option.toLocaleLowerCase("fr-FR")).join(" · ");

  useEffect(() => {
    if (paused || leaving) return;
    const started = performance.now();
    const timer = setTimeout(() => setLeaving(true), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current = Math.max(
        0,
        remaining.current - (performance.now() - started),
      );
    };
  }, [paused, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(
      () => {
        if (root.current?.contains(document.activeElement))
          document
            .querySelector<HTMLButtonElement>(".cart-button")
            ?.focus({ preventScroll: true });
        onDismiss();
      },
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : EXIT_DURATION,
    );
    return () => clearTimeout(timer);
  }, [leaving, onDismiss]);

  return (
    <div
      ref={root}
      className={`cart-toast${leaving ? " is-leaving" : ""}`}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget))
          setFocused(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          setLeaving(true);
        }
      }}
    >
      <span className="cart-toast-check" aria-hidden="true">
        <Check size={17} strokeWidth={1.5} />
      </span>
      <div className="cart-toast-copy">
        <div role="status" aria-live="polite" aria-atomic="true">
          <p className="cart-toast-label">Ajouté au panier</p>
          <p className="cart-toast-name">{name}</p>
          {detail && <p className="cart-toast-detail">{detail}</p>}
        </div>
        <button
          type="button"
          className="cart-toast-link"
          onClick={() => {
            document
              .querySelector<HTMLButtonElement>(".cart-button")
              ?.focus({ preventScroll: true });
            onCart();
          }}
        >
          Voir le panier
        </button>
      </div>
      <button
        type="button"
        className="cart-toast-close"
        aria-label="Fermer la notification"
        onClick={() => setLeaving(true)}
      >
        <X size={17} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>
  );
}
