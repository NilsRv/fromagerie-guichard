import { useState } from "react";
import type { Product } from "../../../../shared/domain/types";
import { formatPrice } from "../../../../shared/catalog";
import { CatalogSection } from "./CatalogSection";
import { decimalInput, indicativeGrams } from "./formatInputs";
import { priceKey } from "./model";

interface Props {
  draft: Product;
  patchProduct: (change: Partial<Product>) => void;
  prices: Record<string, string>;
  setPrices: (prices: Record<string, string>) => void;
  setDirty: (dirty: boolean) => void;
  portion: string;
  setPortion: (portion: string) => void;
  optionText: string;
  setOptionText: (text: string) => void;
  addOption: () => void;
  peopleText: string;
  setPeopleText: (text: string) => void;
  addPeople: () => void;
}
export function SeasonalFields(props: Props) {
  const {
    draft,
    patchProduct,
    prices,
    setPrices,
    setDirty,
    portion,
    setPortion,
  } = props;
  const raclette = draft.id === "raclette";
  const [expanded, setExpanded] = useState<string | null>(null);
  function available(option: string, count: number) {
    return (
      !draft.unavailableOptions?.includes(option) &&
      (!count || !draft.unavailablePeople?.[option]?.includes(count))
    );
  }
  function availability(option: string, count: number, enabled: boolean) {
    if (count)
      patchProduct({
        unavailableOptions: draft.unavailableOptions?.filter(
          (value) => value !== option,
        ),
        unavailablePeople: {
          ...draft.unavailablePeople,
          [option]: enabled
            ? (draft.unavailablePeople?.[option] ?? []).filter(
                (value) => value !== count,
              )
            : [
                ...new Set([
                  ...(draft.unavailablePeople?.[option] ?? []),
                  count,
                ]),
              ],
        },
      });
    else
      patchProduct({
        unavailableOptions: enabled
          ? draft.unavailableOptions?.filter((value) => value !== option)
          : [...new Set([...(draft.unavailableOptions ?? []), option])],
      });
  }
  function price(option: string, count = 0) {
    const value = prices[priceKey(option, count)] ?? "";
    return value && Number.isFinite(Number(value))
      ? formatPrice(Number(value))
      : "Prix à renseigner";
  }
  return (
    <div className="catalog-seasonal-settings">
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
      {raclette && (
        <>
          <CatalogSection title="la portion">
            Le poids d’une portion, commun à toutes les variétés, est repris
            dans l’aide et le récapitulatif client.
          </CatalogSection>
          <label className="catalog-portion-field">
            poids d’une portion
            <div className="catalog-input-unit">
              <input
                required
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={4}
                value={portion}
                onChange={(event) => {
                  setPortion(event.target.value.replace(/[^0-9]/g, ""));
                  setDirty(true);
                }}
              />
              <span aria-hidden="true">g</span>
            </div>
          </label>
        </>
      )}
      <CatalogSection title={raclette ? "vos variétés" : "vos fondues"}>
        {raclette
          ? "Un prix par portion et une disponibilité pour chaque variété. Les clients composent leur assortiment."
          : "Une composition par recette, puis un prix et une disponibilité pour chaque nombre de personnes."}
      </CatalogSection>
      <div className="catalog-config-list catalog-format-settings">
        {draft.options.map((option) => (
          <details
            key={option}
            className="catalog-config-card catalog-format-card admin-catalog-variant"
            name={`catalog-${draft.id}-recipes`}
            open={expanded === option}
            onToggle={(event) => {
              const open = event.currentTarget.open;
              setExpanded((current) =>
                open ? option : current === option ? null : current,
              );
            }}
          >
            <summary>
              <h5>{option}</h5>
              <span className="catalog-format-price">
                {raclette
                  ? price(option)
                  : `dès ${formatPrice(Math.min(...(draft.peopleOptions ?? []).map((count) => Number(prices[priceKey(option, count)] || 0))))}`}
                <small className="catalog-format-meta">
                  {raclette
                    ? "/ portion"
                    : `${draft.peopleOptions?.length ?? 0} formats`}
                </small>
              </span>
              <small className="catalog-format-status">
                {draft.hiddenOptions?.includes(option)
                  ? "Masqué"
                  : (draft.peopleOptions ?? [0]).some((count) =>
                        available(option, count),
                      )
                    ? "Disponible"
                    : "Indisponible"}
              </small>
              <span className="catalog-format-edit">
                {expanded === option ? "Réduire" : "Modifier"}
              </span>
            </summary>
            <div className="catalog-format-body">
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
              </div>
              {!raclette && (
                <label>
                  composition
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={draft.compositions?.[option] ?? ""}
                    onChange={(event) =>
                      patchProduct({
                        compositions: {
                          ...draft.compositions,
                          [option]: event.target.value,
                        },
                      })
                    }
                  />
                </label>
              )}
              {(draft.peopleOptions ?? [0]).map((count) => (
                <div className="admin-catalog-price-row" key={count}>
                  <label>
                    {count ? `${count} personnes · prix` : "prix par portion"}
                    <div className="catalog-input-unit">
                      <input
                        required
                        inputMode="decimal"
                        pattern="[0-9]+([.,][0-9]{1,2})?"
                        maxLength={8}
                        value={prices[priceKey(option, count)] ?? ""}
                        onChange={(event) => {
                          setPrices({
                            ...prices,
                            [priceKey(option, count)]: decimalInput(
                              event.target.value,
                            ),
                          });
                          setDirty(true);
                        }}
                      />
                      <span aria-hidden="true">€</span>
                    </div>
                  </label>
                  <label className="admin-catalog-toggle">
                    <input
                      type="checkbox"
                      checked={available(option, count)}
                      onChange={(event) =>
                        availability(option, count, event.target.checked)
                      }
                    />
                    Disponible
                  </label>
                </div>
              ))}
              <button
                type="button"
                className="text-link"
                disabled={draft.options.length === 1}
                onClick={() =>
                  patchProduct({
                    options: draft.options.filter((value) => value !== option),
                    hiddenOptions: draft.hiddenOptions?.filter(
                      (value) => value !== option,
                    ),
                    unavailableOptions: draft.unavailableOptions?.filter(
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
      <details className="catalog-add-format">
        <summary>
          {raclette ? "Ajouter une variété" : "Ajouter une recette"}
        </summary>
        <div className="admin-catalog-add-row">
          <input
            aria-label="Nouveau format ou variété"
            maxLength={60}
            placeholder={raclette ? "Ex. Truffée" : "Ex. Jurassienne"}
            value={props.optionText}
            onChange={(event) => props.setOptionText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                props.addOption();
              }
            }}
          />
          <button type="button" className="text-link" onClick={props.addOption}>
            Ajouter
          </button>
        </div>
        <p className="admin-catalog-help">
          « Afficher » masque le choix côté client. « Disponible » permet de
          signaler une rupture sans le masquer.
        </p>
      </details>
      {!raclette && (
        <>
          <CatalogSection title="nombre de personnes">
            Le poids indicatif de chaque format est affiché dans l’aide « nombre
            de personnes ». Les tarifs se règlent dans chaque recette.
          </CatalogSection>
          <div className="catalog-config-list catalog-format-settings">
            {draft.peopleOptions?.map((count) => (
              <details
                key={count}
                className="catalog-config-card catalog-format-card"
                name="catalog-fondue-people"
              >
                <summary>
                  <h5>{count} personnes</h5>
                  <small className="catalog-format-weight">
                    {indicativeGrams(draft.weightLabels?.[count])
                      ? `${indicativeGrams(draft.weightLabels?.[count])} g`
                      : "Poids non renseigné"}
                  </small>
                  <small className="catalog-format-status">
                    {draft.hiddenPeopleOptions?.includes(count)
                      ? "Masqué"
                      : "Affiché"}
                  </small>
                  <span className="catalog-format-edit">Modifier</span>
                </summary>
                <div className="catalog-format-body">
                  <label>
                    poids indicatif
                    <div className="catalog-input-unit">
                      <input
                        inputMode="numeric"
                        pattern="[0-9]+"
                        maxLength={7}
                        value={indicativeGrams(draft.weightLabels?.[count])}
                        onChange={(event) => {
                          const grams = event.target.value.replace(
                            /[^0-9]/g,
                            "",
                          );
                          patchProduct({
                            weightLabels: {
                              ...draft.weightLabels,
                              [count]: grams ? `${grams} g` : "",
                            },
                          });
                        }}
                      />
                      <span aria-hidden="true">g</span>
                    </div>
                  </label>
                  <div className="admin-catalog-checks">
                    <label>
                      <input
                        type="checkbox"
                        checked={!draft.hiddenPeopleOptions?.includes(count)}
                        onChange={(event) =>
                          patchProduct({
                            hiddenPeopleOptions: event.target.checked
                              ? draft.hiddenPeopleOptions?.filter(
                                  (value) => value !== count,
                                )
                              : [...(draft.hiddenPeopleOptions ?? []), count],
                          })
                        }
                      />
                      Afficher
                    </label>
                  </div>
                  <button
                    type="button"
                    className="text-link"
                    disabled={draft.peopleOptions?.length === 1}
                    onClick={() =>
                      patchProduct({
                        peopleOptions: draft.peopleOptions?.filter(
                          (value) => value !== count,
                        ),
                        hiddenPeopleOptions: draft.hiddenPeopleOptions?.filter(
                          (value) => value !== count,
                        ),
                        unavailablePeople: Object.fromEntries(
                          Object.entries(draft.unavailablePeople ?? {}).map(
                            ([option, values]) => [
                              option,
                              values.filter((value) => value !== count),
                            ],
                          ),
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
          <details className="catalog-add-format">
            <summary>Ajouter un nombre de convives</summary>
            <div className="admin-catalog-add-row">
              <input
                aria-label="Nouveau nombre de convives"
                inputMode="numeric"
                pattern="[0-9]+"
                maxLength={2}
                placeholder="Nombre de convives"
                value={props.peopleText}
                onChange={(event) =>
                  props.setPeopleText(event.target.value.replace(/[^0-9]/g, ""))
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    props.addPeople();
                  }
                }}
              />
              <button
                type="button"
                className="text-link"
                onClick={props.addPeople}
              >
                Ajouter
              </button>
            </div>
          </details>
        </>
      )}
    </div>
  );
}
