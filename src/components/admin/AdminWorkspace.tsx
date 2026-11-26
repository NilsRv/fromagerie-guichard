import { useEffect, useRef, type ReactNode } from "react";
import { Search } from "lucide-react";
import { MealHelp } from "../MealHelp";
import { Toast } from "../Toast";

export function AdminSectionHeader({
  title,
  id,
  help,
  children,
}: {
  title: string;
  id?: string;
  help?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="admin-section-header">
      <div className="admin-section-title">
        <h2 id={id}>{title}</h2>
        {help && <MealHelp label={`Aide : ${title}`}>{help}</MealHelp>}
      </div>
      {children && <div className="admin-section-tools">{children}</div>}
    </header>
  );
}
export function AdminSearch({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <div className="admin-search">
      <Search size={17} aria-hidden="true" />
      <input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
export function AdminNotice({
  title,
  label,
  onDismiss,
}: {
  title: string;
  label: string;
  onDismiss: () => void;
}) {
  return title ? (
    <Toast key={title} label={label} title={title} onDismiss={onDismiss} />
  ) : null;
}

export function useAdminWindowRefresh(refresh: () => void, onOpen = false) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  useEffect(() => {
    const onFocus = () => latest.current();
    if (onOpen) onFocus();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [onOpen]);
}
