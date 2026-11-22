import { useId, useLayoutEffect, useRef } from "react";
import { PlateauNotes } from "./PlateauNotes";

export function CartNotesPopover({
  anchor,
  value,
  onChange,
  onSave,
  onDismiss,
  canSave,
}) {
  const panel = useRef(null);
  const id = useId();
  useLayoutEffect(() => {
    const el = panel.current;
    let frame;
    function place() {
      const viewport = window.visualViewport;
      const topEdge = (viewport?.offsetTop || 0) + 16;
      const bottomEdge = topEdge + (viewport?.height || innerHeight) - 32;
      const drawer = anchor.closest(".cart-dialog").getBoundingClientRect();
      const rect = anchor.getBoundingClientRect();
      const width = Math.min(420, drawer.width - 32);
      el.style.width = `${width}px`;
      el.style.maxHeight = `${bottomEdge - topEdge}px`;
      const height = el.getBoundingClientRect().height;
      const below = rect.bottom + 10;
      el.style.left = `${Math.max(drawer.left + 16, Math.min(rect.left, drawer.right - width - 16))}px`;
      el.style.top = `${Math.max(topEdge, Math.min(below + height <= bottomEdge ? below : rect.top - height - 10, bottomEdge - height))}px`;
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(place);
    }
    el.showPopover();
    place();
    el.querySelector("textarea").focus({ preventScroll: true });
    const observer = new ResizeObserver(schedule);
    observer.observe(el);
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    window.visualViewport?.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("scroll", schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
      window.visualViewport?.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("scroll", schedule);
      if (anchor.isConnected) anchor.focus({ preventScroll: true });
    };
  }, [anchor]);
  return (
    <form
      ref={panel}
      popover="auto"
      role="dialog"
      aria-modal="false"
      className="cart-note-editor"
      aria-label="Vos précisions"
      onToggle={(event) => {
        if (event.newState === "closed") onDismiss();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onDismiss();
        }
      }}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave) onSave();
      }}
    >
      <PlateauNotes value={value} onChange={onChange} />
      {!canSave && (
        <p id={`${id}-error`} className="field-error" role="status">
          La quantité de cet article dépasserait la limite autorisée.
        </p>
      )}
      <div className="cart-note-editor-footer">
        <button type="button" className="cart-note-cancel" onClick={onDismiss}>
          Annuler
        </button>
        <button
          className="cart-note-save"
          type="submit"
          aria-label="Enregistrer mes précisions"
          disabled={!canSave}
        >
          Enregistrer
        </button>
      </div>
    </form>
  );
}
