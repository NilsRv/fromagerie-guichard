import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
export function Dialog({
  children,
  onClose,
  label,
  describedBy,
  className = "",
}: {
  children: ReactNode;
  onClose: () => void;
  label: string;
  describedBy?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    const overflow = document.body.style.overflow;
    if (!el) return;
    el.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={`dialog ${className}`}
      aria-label={label}
      aria-describedby={describedBy}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      data-lenis-prevent
    >
      <div className="dialog-inner">{children}</div>
    </dialog>
  );
}
