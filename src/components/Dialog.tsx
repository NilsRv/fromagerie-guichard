import { usePageScrollLock } from "../hooks/usePageScrollLock";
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
  usePageScrollLock();
  useEffect(() => {
    const el = ref.current;
    const previous = document.activeElement;
    if (!el) return;
    el.showModal();
    return () => {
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
