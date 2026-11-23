import { useRef, useState } from "react";
import type { FocusEvent, FormEvent } from "react";
import { checkoutFieldError } from "../../shared/domain/checkout-fields";

type CheckoutField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
type FieldErrors = Record<string, string>;

function isCheckoutField(target: EventTarget): target is CheckoutField {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}

export function useCheckoutValidation() {
  const [errors, setErrors] = useState<FieldErrors>({});
  const touched = useRef(new Set<string>());
  function message(input: CheckoutField) {
    return checkoutFieldError(input.id, input.value, {
      checked: input instanceof HTMLInputElement ? input.checked : undefined,
      country:
        input.form?.querySelector<HTMLInputElement>("#billing-country")
          ?.value || "France",
    });
  }
  function update(input: CheckoutField) {
    const next = message(input);
    const id = input.id;
    setErrors((current) => {
      return current[id] === next ? current : { ...current, [id]: next };
    });
  }
  return {
    errors,
    field(id: string) {
      return {
        "data-checkout-field": "",
        "aria-invalid": errors[id] ? true : undefined,
        "aria-describedby": errors[id] ? `${id}-error` : undefined,
      };
    },
    onBlur(event: FocusEvent<HTMLFormElement>) {
      const input = event.target;
      if (!isCheckoutField(input)) return;
      if (!input.hasAttribute("data-checkout-field")) return;
      touched.current.add(input.id);
      update(input);
    },
    onChange(event: FormEvent<HTMLFormElement>) {
      const input = event.target;
      if (!isCheckoutField(input)) return;
      if (
        input.hasAttribute("data-checkout-field") &&
        touched.current.has(input.id)
      )
        update(input);
      if (
        input.id === "billing-country" &&
        touched.current.has("billing-postal-code")
      ) {
        const postal = input.form?.querySelector<HTMLInputElement>(
          "#billing-postal-code",
        );
        if (postal) update(postal);
      }
    },
    validate(form: HTMLFormElement) {
      const fields = [
        ...form.querySelectorAll<CheckoutField>("[data-checkout-field]"),
      ].filter((input) => !input.matches(":disabled"));
      const next = Object.fromEntries(
        fields.map((input) => [input.id, message(input)]),
      );
      fields.forEach((input) => touched.current.add(input.id));
      setErrors(next);
      const first = fields.find((input) => next[input.id]);
      if (first) requestAnimationFrame(() => first.focus());
      return !first;
    },
  };
}
