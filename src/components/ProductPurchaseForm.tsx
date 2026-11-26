import { ExtraPriceNote } from "./ExtraPriceNote";
import {
  plateauTypes,
  optionLabel,
  visibleOptions,
  visiblePeopleOptions,
} from "../../shared/plateau";
import type { FormEvent } from "react";
import type { Customization } from "../../shared/domain/types";
import type { PurchaseProps } from "../types";
import { RaclettePurchaseForm } from "./RaclettePurchaseForm";
import { OccasionChoices, MealPreferences } from "./MealPreferences";
import { lineUnitPrice } from "../../shared/domain/customization";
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
  const options = visibleOptions(product);
  const counts = visiblePeopleOptions(product);
  const initialOption =
    options.find((option) =>
      product.peopleOptions
        ? counts.some((count) => productAvailable(product, option, count))
        : productAvailable(product, option),
    ) ??
    options[0] ??
    product.options[0];
  const people = product.id === "plateau";
  const seasonal = product.id === "fondue";
  const configurable = people || seasonal;
  const [selectedCustomization, setCustomization] = useState<Customization>({
    ...(people
      ? {
          occasion:
            plateauTypes(product).find((type) => type.visible && type.available)
              ?.id ?? plateauTypes(product)[0]?.id,
        }
      : {
          people:
            counts.find((count) =>
              productAvailable(product, initialOption, count),
            ) ??
            counts[0] ??
            2,
        }),
    extras: [],
    comment: "",
  });
  function changeCustomization(value: Customization) {
    setCustomization(value);
  }
  const [selectedOption, setOption] = useState(initialOption);
  const option = options.includes(selectedOption)
    ? selectedOption
    : initialOption;
  const visibleTypes = plateauTypes(product).filter((type) => type.visible);
  const selectedType =
    visibleTypes.find((type) => type.id === selectedCustomization.occasion) ??
    visibleTypes.find((type) => type.available) ??
    visibleTypes[0];
  const customization = people
    ? {
        ...selectedCustomization,
        occasion: selectedType?.id,
        extras: selectedCustomization.extras.filter(
          (id) =>
            selectedType?.accompaniments &&
            (!product.plateauTypes || selectedType.extraIds.includes(id)) &&
            getCatalogSnapshot().extras.some(
              (extra) =>
                extra.id === id &&
                extra.compatibleProducts.includes(product.id),
            ),
        ),
      }
    : seasonal
      ? {
          ...selectedCustomization,
          people: counts.includes(selectedCustomization.people ?? 0)
            ? selectedCustomization.people
            : (counts.find((count) =>
                productAvailable(product, option, count),
              ) ?? counts[0]),
        }
      : selectedCustomization;
  // A catalogue refresh can hide the current choice. Reconcile only those
  // choices so the customer's notes and remaining selections stay intact.
  if (selectedOption !== option) setOption(option);
  if (
    (seasonal && selectedCustomization.people !== customization.people) ||
    (people &&
      (selectedCustomization.occasion !== customization.occasion ||
        selectedCustomization.extras.length !== customization.extras.length))
  )
    setCustomization(customization);
  const price = lineUnitPrice({
    id: product.id,
    option,
    ...(configurable ? { customization } : {}),
  });
  const available =
    (!people || options.includes(option)) &&
    (!people ||
      plateauTypes(product).some(
        (type) =>
          type.id === customization.occasion && type.available && type.visible,
      )) &&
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
          product={product}
          value={customization.occasion ?? "fin-de-repas"}
          onChange={(occasion) =>
            changeCustomization({
              ...customization,
              occasion,
              extras: customization.extras.filter((id) => {
                const type = plateauTypes(product).find(
                  (type) => type.id === occasion,
                );
                return (
                  type?.accompaniments &&
                  (!product.plateauTypes || type.extraIds.includes(id))
                );
              }),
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
              {options.map((value) => (
                <span className="occasion-help-item" key={value}>
                  <strong>{optionLabel(product, value)}</strong>

                  <span>{product.weightLabels?.[value]}</span>
                </span>
              ))}
            </MealHelp>
          )}
          {seasonal && (
            <MealHelp label="Découvrir la composition des fondues">
              {options.map((value) => (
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
                  gridTemplateColumns: `repeat(${Math.max(1, Math.min(3, options.length))}, minmax(0, 1fr))`,
                }
          }
        >
          {options.map((value) => (
            <FormatOption
              key={value}
              name={people ? "plateau-people" : "product-format"}
              value={value}
              label={optionLabel(product, value)}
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
              {counts.map((count) => (
                <span className="occasion-help-item" key={count}>
                  <strong>{count} personnes</strong>
                  <span>{product.weightLabels?.[count]}</span>
                </span>
              ))}
            </MealHelp>
          </legend>
          <div className="plateau-format-choices plateau-people-choices">
            {counts.map((count) => (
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
      {configurable && (
        <ExtraPriceNote product={product} customization={customization} />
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
