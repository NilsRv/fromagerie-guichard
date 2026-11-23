import { CircleAlert } from "lucide-react";

export function CheckoutFieldError({
  id,
  error,
}: {
  id: string;
  error?: string;
}) {
  if (!error) return null;
  return (
    <p id={`${id}-error`} className="checkout-field-error" aria-live="polite">
      <CircleAlert size={14} strokeWidth={1.5} aria-hidden="true" />
      <span>{error}</span>
    </p>
  );
}
