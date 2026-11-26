import { CatalogSection } from "./CatalogSection";
import { useEffect, useRef, useState } from "react";
import { formatPrice } from "../../../../shared/catalog";
import {
  indicativePeople,
  indicativeGrams,
  peopleInput,
  decimalInput,
} from "./formatInputs";
import type { Product, PlateauType } from "../../../../shared/domain/types";
import {
  plateauTypes,
  optionLabel,
  defaultNoteSuggestions,
} from "../../../../shared/plateau";
import { priceKey, type Report } from "./model";

interface Props {
  draft: Product;
  report: Report;
  patchProduct: (change: Partial<Product>) => void;
  prices: Record<string, string>;
  setPrices: (value: Record<string, string>) => void;
  setDirty: (value: boolean) => void;
}
export function PlateauFields({
  draft,
  report,
  patchProduct,
  prices,
  setPrices,
  setDirty,
}: Props) {
  const [expandedFormat, setExpandedFormat] = useState<string | null>(null);
  const addingFormat = useRef(false);
  const formats = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!addingFormat.current) return;
    formats.current
      ?.querySelector<HTMLInputElement>("details[open] input")
      ?.focus();
    addingFormat.current = false;
  }, [draft.options]);
  const types = plateauTypes(
    draft,
    report.extras
      .filter((extra) => extra.compatibleProducts.includes("plateau"))
      .map((extra) => extra.id),
  );
  function patchType(id: string, change: Partial<PlateauType>) {
    patchProduct({
      plateauTypes: types.map((type) =>
        type.id === id ? { ...type, ...change } : type,
      ),
    });
  }
  const suggestions = draft.noteSuggestions ?? defaultNoteSuggestions;
  return (
    <div className="catalog-plateau-settings">
      <label className="admin-catalog-toggle">
        <input
          type="checkbox"
          checked={draft.available !== false && draft.active !== false}
          onChange={(event) =>
            patchProduct({ active: true, available: event.target.checked })
          }
        />
        Disponible à la commande
      </label>
      <CatalogSection title="types de plateau">
        La préparation, les accompagnements proposés et le supplément éventuel.
      </CatalogSection>
      <div className="catalog-config-list catalog-type-settings">
        {types.map((type) => (
          <details className="catalog-config-card" key={type.id}>
            <summary>
              {type.name || "Nouveau type"}
              <small>
                {!type.visible
                  ? "Masqué"
                  : !type.available
                    ? "Indisponible"
                    : "Disponible"}
              </small>
            </summary>
            <div className="catalog-config-body">
              <label>
                nom
                <input
                  required
                  maxLength={80}
                  value={type.name}
                  onChange={(event) =>
                    patchType(type.id, { name: event.target.value })
                  }
                />
              </label>
              <label>
                description
                <textarea
                  rows={2}
                  maxLength={500}
                  value={type.description}
                  onChange={(event) =>
                    patchType(type.id, { description: event.target.value })
                  }
                />
              </label>
              <label>
                supplément par plateau (€)
                <input
                  type="number"
                  min="0"
                  max="10000"
                  step="0.01"
                  required
                  value={
                    Number.isFinite(type.priceAdjustment)
                      ? type.priceAdjustment
                      : ""
                  }
                  onChange={(event) =>
                    patchType(type.id, {
                      priceAdjustment:
                        event.target.value === ""
                          ? NaN
                          : Number(event.target.value),
                    })
                  }
                />
              </label>
              <p className="admin-catalog-help">
                Ajouté au prix du nombre de personnes choisi. 0 € : aucun
                supplément.
              </p>
              <div className="admin-catalog-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={type.visible}
                    onChange={(event) =>
                      patchType(type.id, { visible: event.target.checked })
                    }
                  />
                  Afficher
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={type.available}
                    onChange={(event) =>
                      patchType(type.id, { available: event.target.checked })
                    }
                  />
                  Disponible
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={type.accompaniments}
                    onChange={(event) =>
                      patchType(type.id, {
                        accompaniments: event.target.checked,
                      })
                    }
                  />
                  Proposer des accompagnements
                </label>
              </div>
              {type.accompaniments && (
                <fieldset className="catalog-extra-selection">
                  <legend>accompagnements proposés</legend>
                  {report.extras
                    .filter((extra) =>
                      extra.compatibleProducts.includes("plateau"),
                    )
                    .map((extra) => (
                      <label className="admin-catalog-toggle" key={extra.id}>
                        <input
                          type="checkbox"
                          checked={type.extraIds.includes(extra.id)}
                          onChange={(event) =>
                            patchType(type.id, {
                              extraIds: event.target.checked
                                ? [...type.extraIds, extra.id]
                                : type.extraIds.filter((id) => id !== extra.id),
                            })
                          }
                        />
                        {extra.label}
                        {!extra.available && <small>indisponible</small>}
                      </label>
                    ))}
                </fieldset>
              )}
              <button
                className="text-link"
                type="button"
                disabled={types.length === 1}
                onClick={() =>
                  patchProduct({
                    plateauTypes: types.filter((value) => value.id !== type.id),
                  })
                }
              >
                Supprimer ce type
              </button>
            </div>
          </details>
        ))}
      </div>
      <button
        className="text-link"
        type="button"
        disabled={types.length >= 10}
        onClick={() =>
          patchProduct({
            plateauTypes: [
              ...types,
              {
                id: `type-${crypto.randomUUID().slice(0, 8)}`,
                name: "Nouveau type",
                description: "",
                accompaniments: false,
                extraIds: [],
                available: true,
                visible: false,
                priceAdjustment: 0,
              },
            ],
          })
        }
      >
        Ajouter un type de plateau
      </button>
      <CatalogSection title="nombre de personnes">
        Un tarif par format. Une fourchette est possible, par exemple « 4/5
        personnes ».
      </CatalogSection>
      <div
        ref={formats}
        className="catalog-config-list catalog-format-settings"
      >
        {draft.options.map((option) => (
          <details
            className="admin-catalog-variant catalog-config-card catalog-format-card"
            key={option}
            name="catalog-plateau-formats"
            open={expandedFormat === option}
            onToggle={(event) => {
              const open = event.currentTarget.open;
              setExpandedFormat((current) =>
                open ? option : current === option ? null : current,
              );
            }}
          >
            <summary>
              <h5>
                {indicativePeople(optionLabel(draft, option))
                  ? `${indicativePeople(optionLabel(draft, option))} personnes`
                  : "Nouveau format"}
              </h5>
              <span className="catalog-format-price">
                {prices[priceKey(option)]?.trim() &&
                Number.isFinite(
                  Number(prices[priceKey(option)].replace(",", ".")),
                )
                  ? formatPrice(
                      Number(prices[priceKey(option)].replace(",", ".")),
                    )
                  : "Prix à renseigner"}
                <small className="catalog-format-meta">
                  {indicativeGrams(draft.weightLabels?.[option])
                    ? `/ ${indicativeGrams(draft.weightLabels?.[option])} g`
                    : "Poids non renseigné"}
                </small>
              </span>
              <small className="catalog-format-status">
                {draft.hiddenOptions?.includes(option)
                  ? "Masqué"
                  : draft.unavailableOptions?.includes(option)
                    ? "Indisponible"
                    : "Disponible"}
              </small>
              <span className="catalog-format-edit">
                {expandedFormat === option ? "Réduire" : "Modifier"}
              </span>
            </summary>
            <div className="catalog-format-body">
              <label>
                nombre de personnes indicatif
                <div className="catalog-input-unit catalog-input-people">
                  <input
                    required
                    inputMode="numeric"
                    pattern="[0-9]+(/[0-9]+)?"
                    maxLength={15}
                    value={indicativePeople(optionLabel(draft, option))}
                    onChange={(event) => {
                      const count = peopleInput(event.target.value);
                      patchProduct({
                        optionLabels: {
                          ...draft.optionLabels,
                          [option]: count ? `${count} personnes` : "",
                        },
                      });
                    }}
                  />
                  <span aria-hidden="true">personnes</span>
                </div>
              </label>
              <div className="catalog-format-measures">
                <label>
                  prix
                  <div className="catalog-input-unit">
                    <input
                      inputMode="decimal"
                      pattern="[0-9]+([.,][0-9]{1,2})?"
                      maxLength={8}
                      required
                      value={prices[priceKey(option)] ?? ""}
                      onChange={(event) => {
                        setPrices({
                          ...prices,
                          [priceKey(option)]: decimalInput(event.target.value),
                        });
                        setDirty(true);
                      }}
                    />
                    <span aria-hidden="true">€</span>
                  </div>
                </label>
                <label>
                  poids indicatif (g)
                  <div className="catalog-input-unit">
                    <input
                      inputMode="numeric"
                      pattern="[0-9]+"
                      maxLength={7}
                      value={indicativeGrams(draft.weightLabels?.[option])}
                      onChange={(event) => {
                        const grams = event.target.value.replace(/[^0-9]/g, "");
                        patchProduct({
                          weightLabels: {
                            ...draft.weightLabels,
                            [option]: grams ? `${grams} g` : "",
                          },
                        });
                      }}
                    />
                    <span aria-hidden="true">g</span>
                  </div>
                </label>
              </div>
              <div className="admin-catalog-checks">
                <label>
                  <input
                    type="checkbox"
                    checked={!draft.hiddenOptions?.includes(option)}
                    onChange={(event) =>
                      patchProduct({
                        hiddenOptions: event.target.checked
                          ? draft.hiddenOptions?.filter(
                              (value) => value !== option,
                            )
                          : [...(draft.hiddenOptions ?? []), option],
                      })
                    }
                  />
                  Afficher
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={!draft.unavailableOptions?.includes(option)}
                    onChange={(event) =>
                      patchProduct({
                        unavailableOptions: event.target.checked
                          ? draft.unavailableOptions?.filter(
                              (value) => value !== option,
                            )
                          : [...(draft.unavailableOptions ?? []), option],
                      })
                    }
                  />
                  Disponible
                </label>
              </div>
              <button
                className="text-link"
                type="button"
                disabled={draft.options.length === 1}
                onClick={() =>
                  patchProduct({
                    options: draft.options.filter((value) => value !== option),
                    unavailableOptions: draft.unavailableOptions?.filter(
                      (value) => value !== option,
                    ),
                    hiddenOptions: draft.hiddenOptions?.filter(
                      (value) => value !== option,
                    ),
                  })
                }
              >
                Supprimer
              </button>
            </div>
          </details>
        ))}
      </div>
      <button
        className="text-link"
        type="button"
        disabled={draft.options.length >= 20}
        onClick={() => {
          const id = `format-${crypto.randomUUID().slice(0, 8)}`;
          addingFormat.current = true;
          setExpandedFormat(id);
          patchProduct({
            options: [...draft.options, id],
            optionLabels: { ...draft.optionLabels, [id]: "" },
            hiddenOptions: [...(draft.hiddenOptions ?? []), id],
          });
          setPrices({ ...prices, [priceKey(id)]: "0" });
        }}
      >
        Ajouter un format
      </button>
      <CatalogSection title="précisions prédéfinies">
        Les suggestions proposées dans « vos précisions ». Le client peut les
        compléter librement.
      </CatalogSection>
      <div className="catalog-config-list">
        {suggestions.map((suggestion, index) => (
          <div className="catalog-suggestion-row" key={index}>
            <input
              aria-label={`Précision prédéfinie ${index + 1}`}
              required
              maxLength={100}
              value={suggestion}
              onChange={(event) =>
                patchProduct({
                  noteSuggestions: suggestions.map((value, i) =>
                    i === index ? event.target.value : value,
                  ),
                })
              }
            />
            <button
              type="button"
              className="text-link"
              aria-label={`Supprimer la précision ${index + 1}`}
              onClick={() =>
                patchProduct({
                  noteSuggestions: suggestions.filter((_, i) => i !== index),
                })
              }
            >
              Retirer
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="text-link"
        disabled={suggestions.length >= 8}
        onClick={() =>
          patchProduct({
            noteSuggestions: [...suggestions, "Nouvelle précision "],
          })
        }
      >
        Ajouter une suggestion
      </button>
    </div>
  );
}
