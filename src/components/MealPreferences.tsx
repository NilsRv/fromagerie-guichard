import type {
  Customization,
  Occasion,
  Product,
} from "../../shared/domain/types";
import { Check } from "lucide-react";
import { PlateauNotes } from "./PlateauNotes";
import { plateauTypes } from "../../shared/plateau";
import { accompaniments } from "../../shared/domain/customization";
import { formatPrice } from "../../shared/catalog";
import { MealHelp } from "./MealHelp";
import { FormatOption } from "./FormatOption";

export function OccasionChoices({
  value,
  onChange,
  product,
}: {
  product: Product;
  value: Occasion;
  onChange: (value: Occasion) => void;
}) {
  return (
    <fieldset className="plateau-formats meal-occasion">
      <legend className="meal-help-legend">
        votre plateau
        <MealHelp label="Comprendre les préparations du plateau">
          {plateauTypes(product)
            .filter((type) => type.visible)
            .map((item) => (
              <span className="occasion-help-item" key={item.id}>
                <strong>{item.name.toLocaleLowerCase("fr-FR")}</strong>
                <span>{item.description}</span>
              </span>
            ))}
        </MealHelp>
      </legend>
      <div className="meal-occasion-choices">
        {plateauTypes(product)
          .filter((type) => type.visible)
          .map((item) => (
            <FormatOption
              key={item.id}
              name="occasion"
              value={item.id}
              label={item.name.toLocaleLowerCase("fr-FR")}
              disabled={!item.available}
              checked={value === item.id}
              onChange={() => onChange(item.id)}
              occasion
            />
          ))}
      </div>
    </fieldset>
  );
}
export function MealPreferences({
  product,
  value,
  onChange,
}: {
  product: Product;
  value: Customization;
  onChange: (value: Customization) => void;
}) {
  const seasonal = product.id !== "plateau";
  const type = plateauTypes(
    product,
    accompaniments
      .filter((extra) => extra.compatibleProducts.includes(product.id))
      .map((extra) => extra.id),
  ).find((type) => type.id === value.occasion);
  const extras = accompaniments.filter(
    (extra) =>
      extra.compatibleProducts.includes(product.id) &&
      (seasonal ||
        Boolean(type?.accompaniments && type.extraIds.includes(extra.id))),
  );
  return (
    <div className="meal-preferences">
      {extras.length > 0 && (
        <fieldset className="meal-extras">
          <legend>
            pour accompagner <span>facultatif</span>
          </legend>
          <div className="meal-extras-list">
            {extras.map((extra) => (
              <label
                className="meal-extra"
                key={extra.id}
                data-selected={value.extras.includes(extra.id) || undefined}
              >
                <span className="meal-extra-control">
                  <input
                    disabled={
                      !extra.available && !value.extras.includes(extra.id)
                    }
                    type="checkbox"
                    checked={value.extras.includes(extra.id)}
                    onChange={(e) =>
                      onChange({
                        ...value,
                        extras: e.target.checked
                          ? [...value.extras, extra.id]
                          : value.extras.filter((x) => x !== extra.id),
                      })
                    }
                  />
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                </span>
                <span className="meal-extra-copy">
                  <strong>{extra.label}</strong>
                  <small>
                    {extra.available
                      ? extra.detail
                      : "Momentanément indisponible"}
                  </small>
                </span>
                {extra.price !== undefined && (
                  <span className="meal-extra-price">
                    + {formatPrice(extra.price)}
                  </span>
                )}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {!seasonal && (
        <PlateauNotes
          value={value.comment}
          onChange={(comment) => onChange({ ...value, comment })}
        />
      )}
    </div>
  );
}
