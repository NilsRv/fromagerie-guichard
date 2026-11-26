import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";

const DURATION = 5000;
const EXIT_DURATION = 180;

export function Toast({
  label,
  title,
  detail,
  action,
  onDismiss,
  restoreFocus,
}: {
  label: string;
  title: string;
  detail?: string;
  action?: ReactNode;
  onDismiss: () => void;
  restoreFocus?: () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const remaining = useRef(DURATION);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const paused = hovered || focused;
  const previousFocus = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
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
        if (root.current?.contains(document.activeElement)) {
          if (restoreFocus) restoreFocus();
          else if (previousFocus.current?.isConnected) {
            const target = previousFocus.current.matches(":disabled")
              ? previousFocus.current
                  .closest("form")
                  ?.querySelector<HTMLElement>(
                    "button:not(:disabled), input:not(:disabled), textarea:not(:disabled)",
                  )
              : previousFocus.current;
            target?.focus({ preventScroll: true });
          }
        }
        onDismiss();
      },
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : EXIT_DURATION,
    );
    return () => clearTimeout(timer);
  }, [leaving, onDismiss, restoreFocus]);

  return createPortal(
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
          <p className="cart-toast-label">{label}</p>
          <p className="cart-toast-name">{title}</p>
          {detail && <p className="cart-toast-detail">{detail}</p>}
        </div>
        {action}
      </div>
      <button
        type="button"
        className="cart-toast-close"
        aria-label="Fermer la notification"
        onClick={() => setLeaving(true)}
      >
        <X size={17} strokeWidth={1.5} aria-hidden="true" />
      </button>
    </div>,
    document.body,
  );
}
