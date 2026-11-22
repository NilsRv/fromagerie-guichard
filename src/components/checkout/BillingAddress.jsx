import { CheckoutFieldError } from "../CheckoutFieldError";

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

function BillingField({ name, value, onChange, validation }) {
  const { id, label, optional, ...input } = fields[name];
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

export function BillingAddress({ value, onChange, validation, disabled }) {
  const field = (name) => (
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
      {["country", "address", "line2"].map(field)}
      <div className="checkout-field-pair">
        <div>{field("postalCode")}</div>
        <div>{field("city")}</div>
      </div>
    </fieldset>
  );
}
