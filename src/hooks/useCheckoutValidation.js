import { useRef, useState } from "react";
import { checkoutFieldError } from "../domain/checkout-fields";

export function useCheckoutValidation() {
  const [errors, setErrors] = useState({});
  const touched = useRef(new Set());
  function message(input) {
    return checkoutFieldError(input.id, input.value, {
      checked: input.checked,
      country: input.form?.querySelector("#billing-country")?.value || "France",
    });
  }
  function update(input) {
    setErrors((current) => {
      const next = message(input);
      return current[input.id] === next
        ? current
        : { ...current, [input.id]: next };
    });
  }
  return {
    errors,
    field(id) {
      return {
        "data-checkout-field": "",
        "aria-invalid": errors[id] ? true : undefined,
        "aria-describedby": errors[id] ? `${id}-error` : undefined,
      };
    },
    onBlur(event) {
      const input = event.target;
      if (!input.hasAttribute("data-checkout-field")) return;
      touched.current.add(input.id);
      update(input);
    },
    onChange(event) {
      const input = event.target;
      if (
        input.hasAttribute("data-checkout-field") &&
        touched.current.has(input.id)
      )
        update(input);
      if (
        input.id === "billing-country" &&
        touched.current.has("billing-postal-code")
      ) {
        const postal = input.form?.querySelector("#billing-postal-code");
        if (postal) update(postal);
      }
    },
    validate(form) {
      const fields = [...form.querySelectorAll("[data-checkout-field]")].filter(
        (input) => !input.matches(":disabled"),
      );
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
