import { CheckoutFieldError } from "../CheckoutFieldError";
import type { Dispatch, SetStateAction } from "react";
import type { useCheckoutValidation } from "../../hooks/useCheckoutValidation";

type BillingAddressValue = Record<keyof typeof fields, string>;
interface BillingAddressProps {
  value: BillingAddressValue;
  onChange: Dispatch<SetStateAction<BillingAddressValue>>;
  validation: ReturnType<typeof useCheckoutValidation>;
  disabled?: boolean;
}

const fields = {
  country: {
    id: "billing-country",
    label: "pays",
    autoComplete: "billing country-name",
    maxLength: 80,
  },
  address: {
    id: "billing-address",
    label: "adresse",
    autoComplete: "billing address-line1",
    maxLength: 200,
  },
  line2: {
    id: "billing-line2",
    label: "complément d’adresse",
    autoComplete: "billing address-line2",
    maxLength: 200,
    optional: true,
  },
  postalCode: {
    id: "billing-postal-code",
    label: "code postal",
    autoComplete: "billing postal-code",
    maxLength: 12,
  },
  city: {
    id: "billing-city",
    label: "ville",
    autoComplete: "billing address-level2",
    maxLength: 100,
  },
};

function BillingField({
  name,
  value,
  onChange,
  validation,
}: {
  name: keyof typeof fields;
  value: string;
  onChange: BillingAddressProps["onChange"];
  validation: BillingAddressProps["validation"];
}) {
  const { id, label, optional, ...input } = {
    optional: false,
    ...fields[name],
  };
  return (
    <>
      <label htmlFor={id}>
        {label}
        {optional && (
          <>
            {" "}
            <span>facultatif</span>
          </>
        )}
      </label>
      <input
        {...input}
        id={id}
        {...validation.field(id)}
        required={!optional}
        minLength={optional ? undefined : 2}
        value={value}
        onChange={(event) => {
          const next = event.target.value;
          onChange((current) => ({ ...current, [name]: next }));
        }}
      />
      <CheckoutFieldError id={id} error={validation.errors[id]} />
    </>
  );
}

export function BillingAddress({
  value,
  onChange,
  validation,
  disabled,
}: BillingAddressProps) {
  const field = (name: keyof typeof fields) => (
    <BillingField
      key={name}
      name={name}
      value={value[name]}
      onChange={onChange}
      validation={validation}
    />
  );
  return (
    <fieldset className="checkout-section checkout-billing" disabled={disabled}>
      <legend>adresse de facturation</legend>
      {(["country", "address", "line2"] as const).map(field)}
      <div className="checkout-field-pair">
        <div>{field("postalCode")}</div>
        <div>{field("city")}</div>
      </div>
    </fieldset>
  );
}
