import type { FormEvent } from "react";
import type { Customization } from "../../shared/domain/types";
import type { PurchaseProps } from "../types";
import { RaclettePurchaseForm } from "./RaclettePurchaseForm";
import { OccasionChoices, MealPreferences } from "./MealPreferences";
import {
  lineUnitPrice,
  hasUnpricedExtra,
} from "../../shared/domain/customization";
import { useState } from "react";
import { FormatOption } from "./FormatOption";
import { PurchaseActions } from "./PurchaseActions";
import { MealHelp } from "./MealHelp";
import { addCartItem } from "../../shared/domain/cart";
import {
  formatPrice,
  productAvailable,
  getCatalogSnapshot,
} from "../../shared/catalog";

export function ProductPurchaseForm(props: PurchaseProps) {
  return props.product.id === "raclette" ? (
    <RaclettePurchaseForm {...props} />
  ) : (
    <StandardProductPurchaseForm {...props} />
  );
}
function StandardProductPurchaseForm({ product, cart, onAdd }: PurchaseProps) {
  const initialOption =
    product.options.find((option) =>
      product.peopleOptions
        ? product.peopleOptions.some((count) =>
            productAvailable(product, option, count),
          )
        : productAvailable(product, option),
    ) ?? product.options[0];
  const people = product.id === "plateau";
  const seasonal = product.id === "fondue";
  const configurable = people || seasonal;
  const [customization, setCustomization] = useState<Customization>({
    ...(people
      ? { occasion: "fin-de-repas" }
      : {
          people:
            product.peopleOptions?.find((count) =>
              productAvailable(product, initialOption, count),
            ) ??
            product.peopleOptions?.[0] ??
            2,
        }),
    extras: [],
    comment: "",
  });
  function changeCustomization(value: Customization) {
    setCustomization(value);
  }
  const [option, setOption] = useState(initialOption);
  const price = lineUnitPrice({
    id: product.id,
    option,
    ...(configurable ? { customization } : {}),
  });
  const available =
    productAvailable(
      product,
      option,
      seasonal ? customization.people : undefined,
    ) &&
    !customization.extras.some(
      (id) =>
        !getCatalogSnapshot().extras.find((extra) => extra.id === id)
          ?.available,
    );
  const canAdd =
    available &&
    addCartItem(
      cart,
      product,
      option,
      1,
      configurable ? customization : undefined,
    ) !== cart;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canAdd) return;
    onAdd(product, option, 1, configurable ? customization : undefined);
  }
  return (
    <form className="plateau-form" onSubmit={submit}>
      {people && (
        <OccasionChoices
          value={customization.occasion ?? "fin-de-repas"}
          onChange={(occasion) =>
            changeCustomization({
              ...customization,
              occasion,
              extras: occasion === "dinatoire" ? customization.extras : [],
            })
          }
        />
      )}
      <fieldset
        className="plateau-formats"
        aria-label={
          people ? "nombre de personnes" : seasonal ? "votre fondue" : undefined
        }
      >
        <legend className={configurable ? "meal-help-legend" : undefined}>
          {people
            ? "nombre de personnes"
            : seasonal
              ? "votre fondue"
              : "votre format : "}
          {people && (
            <MealHelp label="Voir les poids des plateaux">
              {product.options.map((value) => (
                <span className="occasion-help-item" key={value}>
                  <strong>{value}</strong>
                  <span>{product.weightLabels?.[value]}</span>
                </span>
              ))}
            </MealHelp>
          )}
          {seasonal && (
            <MealHelp label="Découvrir la composition des fondues">
              {product.options.map((value) => (
                <span className="occasion-help-item" key={value}>
                  <strong>{value.toLocaleLowerCase("fr-FR")}</strong>
                  <span>{product.compositions?.[value]}</span>
                </span>
              ))}
            </MealHelp>
          )}
          {!configurable && <span>{option}</span>}
        </legend>
        <div
          className={`plateau-format-choices${people ? " plateau-people-choices" : seasonal ? " meal-occasion-choices" : ""}`}
          style={
            configurable
              ? undefined
              : {
                  gridTemplateColumns: `repeat(${Math.min(3, product.options.length)}, minmax(0, 1fr))`,
                }
          }
        >
          {product.options.map((value) => (
            <FormatOption
              key={value}
              name={people ? "plateau-people" : "product-format"}
              value={value}
              disabled={!productAvailable(product, value)}
              checked={option === value}
              onChange={() => {
                setOption(value);
              }}
              occasion={seasonal}
            />
          ))}
        </div>
      </fieldset>
      {seasonal && (
        <fieldset
          className="plateau-formats fondue-people"
          aria-label="nombre de personnes"
        >
          <legend className="meal-help-legend">
            nombre de personnes
            <MealHelp label="Voir les poids des fondues">
              {product.peopleOptions?.map((count) => (
                <span className="occasion-help-item" key={count}>
                  <strong>{count} personnes</strong>
                  <span>{product.weightLabels?.[count]}</span>
                </span>
              ))}
            </MealHelp>
          </legend>
          <div className="plateau-format-choices plateau-people-choices">
            {product.peopleOptions?.map((count) => (
              <FormatOption
                key={count}
                name="fondue-people"
                value={count}
                label={`${count} personnes`}
                disabled={!productAvailable(product, option, count)}
                checked={customization.people === count}
                onChange={() =>
                  changeCustomization({ ...customization, people: count })
                }
              />
            ))}
          </div>
        </fieldset>
      )}
      {configurable && (
        <MealPreferences
          product={product}
          value={customization}
          onChange={changeCustomization}
        />
      )}
      {configurable ? (
        <div className="plateau-price" aria-live="polite" aria-atomic="true">
          {price === undefined ? "Prix à confirmer" : formatPrice(price)}
        </div>
      ) : (
        <div className="selection-price" aria-live="polite" aria-atomic="true">
          <span>
            {price === undefined ? "Prix à confirmer" : formatPrice(price)}
          </span>
          <p>Confirmé par téléphone avant préparation.</p>
        </div>
      )}
      {hasUnpricedExtra({ customization }) && (
        <p className="meal-price-note">
          Supplément charcuterie en plus, à confirmer par la boutique.
        </p>
      )}
      {!canAdd && (
        <p className="meal-price-note" role="status">
          {available
            ? "Votre panier a atteint sa limite pour cette sélection."
            : "Cette sélection est momentanément indisponible."}
        </p>
      )}
      <PurchaseActions disabled={!canAdd} />
    </form>
  );
}
