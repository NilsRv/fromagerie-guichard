import { useEffect, useRef, useState } from "react";

export function AdminAccountMenu({
  email,
  onSignOut,
}: {
  email: string;
  onSignOut: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return (
    <div
      className="admin-account-menu"
      ref={root}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="admin-user-email"
        ref={trigger}
        title={email}
        aria-expanded={open}
        aria-controls="admin-account-dropdown"
        onClick={() => setOpen(!open)}
      >
        <span className="nav-label">{email}</span>
      </button>
      {open && (
        <div className="admin-account-dropdown" id="admin-account-dropdown">
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSignOut();
              } finally {
                setBusy(false);
                setOpen(false);
              }
            }}
          >
            {busy ? "Déconnexion…" : "Déconnexion"}
          </button>
        </div>
      )}
    </div>
  );
}
