import { SeasonalFields } from "./SeasonalFields";
import { CatalogSection } from "./CatalogSection";
import { CatalogPhotography } from "./CatalogPhotography";
import { PlateauFields } from "./PlateauFields";
import { useState } from "react";
import type { Product } from "../../../../shared/domain/types.ts";
import { MealHelp } from "../../MealHelp";
import { slug, priceKey, type Report } from "./model.ts";
interface Props {
  draft: Product;
  exists: boolean;
  formId: string;
  report: Report;
  patchProduct: (change: Partial<Product>) => void;
  portion: string;
  setPortion: (value: string) => void;
  perKg: string;
  setPerKg: (value: string) => void;
  prices: Record<string, string>;
  setPrices: (value: Record<string, string>) => void;
  setDirty: (value: boolean) => void;
  optionText: string;
  setOptionText: (value: string) => void;
  peopleText: string;
  setPeopleText: (value: string) => void;
  addOption: () => void;
  addPeople: () => void;
  upload: (file: File) => Promise<void>;
}
export function CatalogProductFields(props: Props) {
  const {
    draft,
    exists,
    formId,
    report,
    patchProduct,
    perKg,
    setPerKg,
    prices,
    setPrices,
    setDirty,
    optionText,
    setOptionText,
    addOption,
    upload,
  } = props;
  const [panel, setPanel] = useState(exists ? "prices" : "content");
  const core = ["plateau", "raclette", "fondue"].includes(draft.id);
  const tabs = [
    [
      "prices",
      draft.id === "raclette" ? "variétés & tarifs" : "formats & tarifs",
    ],
    ["content", "présentation"],
    ["image", "photographie"],
  ];
  function mark(change: () => void) {
    change();
    setDirty(true);
  }
  return (
    <div
      data-product={draft.id}
      onInvalidCapture={(event) => {
        const section =
          event.target instanceof HTMLElement
            ? event.target.closest<HTMLElement>("[data-editor-panel]")
            : null;
        if (event.target instanceof HTMLElement)
          event.target.closest("details")?.setAttribute("open", "");
        if (section?.hidden) {
          event.preventDefault();
          setPanel(section.dataset.editorPanel ?? "prices");
          const target = event.target;
          if (target instanceof HTMLElement)
            requestAnimationFrame(() => target.focus());
        }
      }}
    >
      <div
        className="catalog-editor-tabs"
        role="tablist"
        aria-label="Éditer le produit"
      >
        {tabs.map(([id, label], index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`${formId}-tab-${id}`}
            aria-controls={`${formId}-panel-${id}`}
            aria-selected={panel === id}
            tabIndex={panel === id ? 0 : -1}
            onClick={() => setPanel(id)}
            onKeyDown={(event) => {
              const next =
                event.key === "ArrowRight"
                  ? (index + 1) % tabs.length
                  : event.key === "ArrowLeft"
                    ? (index + tabs.length - 1) % tabs.length
                    : event.key === "Home"
                      ? 0
                      : event.key === "End"
                        ? tabs.length - 1
                        : null;
              if (next === null) return;
              event.preventDefault();
              const nextId = tabs[next][0];
              setPanel(nextId);
              document.getElementById(`${formId}-tab-${nextId}`)?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <section
        hidden={panel !== "prices"}
        data-editor-panel="prices"
        id={`${formId}-panel-prices`}
        aria-labelledby={`${formId}-tab-prices`}
        role="tabpanel"
      >
        {draft.id === "plateau" ? (
          <PlateauFields
            draft={draft}
            report={report}
            patchProduct={patchProduct}
            prices={prices}
            setPrices={setPrices}
            setDirty={setDirty}
          />
        ) : draft.id === "raclette" || draft.id === "fondue" ? (
          <SeasonalFields {...props} />
        ) : (
          <>
            <CatalogSection title="vos formats">
              Les formats et leurs tarifs sont proposés sur la fiche produit.
            </CatalogSection>
            <div className="catalog-availability">
              <label className="admin-catalog-toggle">
                <input
                  type="checkbox"
                  checked={draft.active !== false}
                  onChange={(event) =>
                    patchProduct({ active: event.target.checked })
                  }
                />
                Afficher dans la sélection
              </label>
              <label className="admin-catalog-toggle">
                <input
                  type="checkbox"
                  checked={draft.available !== false}
                  onChange={(event) =>
                    patchProduct({ available: event.target.checked })
                  }
                />
                Disponible à la commande
              </label>
            </div>
            <div className="catalog-inline-field">
              <label htmlFor={`${formId}-kg`}>
                prix au kilo{" "}
                <MealHelp label="Prix au kilo et formats">
                  Renseignez ce tarif pour une vente à la coupe. Les montants
                  des formats ci-dessous restent les prix facturés. Sans tarif
                  au kilo, l’achat rapide ajoute directement le premier format.
                </MealHelp>
              </label>
              <div className="catalog-input-unit">
                <input
                  id={`${formId}-kg`}
                  inputMode="decimal"
                  placeholder="À la pièce"
                  value={perKg}
                  onChange={(event) => mark(() => setPerKg(event.target.value))}
                />
                <span aria-hidden="true">€/kg</span>
              </div>
            </div>
            <div className="catalog-variants">
              {draft.options.map((option) => (
                <section className="admin-catalog-variant" key={option}>
                  <h5>{option}</h5>
                  <div className="admin-catalog-price-row">
                    <label>
                      <span>prix (€)</span>
                      <div className="catalog-input-unit">
                        <input
                          inputMode="decimal"
                          required
                          value={prices[priceKey(option)] ?? ""}
                          onChange={(event) =>
                            mark(() =>
                              setPrices({
                                ...prices,
                                [priceKey(option)]: event.target.value,
                              }),
                            )
                          }
                        />
                        <span aria-hidden="true">€</span>
                      </div>
                    </label>
                    <label className="admin-catalog-toggle">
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
                </section>
              ))}
            </div>
            <details className="catalog-add-format">
              <summary>Ajouter un format</summary>
              <div className="admin-catalog-add-row">
                <input
                  aria-label="Nouveau format ou variété"
                  maxLength={60}
                  placeholder="Nom du format"
                  value={optionText}
                  onChange={(event) => setOptionText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      addOption();
                    }
                  }}
                />
                <button className="text-link" type="button" onClick={addOption}>
                  Ajouter
                </button>
              </div>
              <p className="admin-catalog-help">
                Les formats existants sont conservés pour les paniers en cours.
                Décochez « Disponible » pour les retirer de la vente.
              </p>
            </details>
          </>
        )}
      </section>
      <section
        hidden={panel !== "content"}
        data-editor-panel="content"
        id={`${formId}-panel-content`}
        aria-labelledby={`${formId}-tab-content`}
        role="tabpanel"
      >
        <CatalogSection title="côté client">
          {core
            ? "Le contenu de votre page, au-dessus des choix et dans les informations du produit."
            : "Le nom, le sous-titre et le filtre reprennent ceux de la sélection Épicerie."}
        </CatalogSection>
        {!core && (
          <>
            <label htmlFor={`${formId}-name`}>nom</label>
            <input
              id={`${formId}-name`}
              required
              maxLength={120}
              value={draft.name}
              onChange={(e) => patchProduct({ name: e.target.value })}
            />
          </>
        )}
        {!exists && (
          <details className="catalog-add-format">
            <summary>Référence du produit</summary>
            <label htmlFor={`${formId}-id`}>référence</label>
            <input
              id={`${formId}-id`}
              placeholder={slug(draft.name)}
              maxLength={60}
              pattern="[a-z0-9][a-z0-9-]{1,59}"
              value={draft.id}
              onChange={(e) => patchProduct({ id: e.target.value })}
            />
          </details>
        )}
        {!core && (
          <div className="admin-catalog-two">
            <div>
              <label htmlFor={`${formId}-usage`}>sous-titre de carte</label>
              <input
                id={`${formId}-usage`}
                placeholder="Ex. Pour accompagner les fromages"
                maxLength={160}
                value={draft.usage ?? ""}
                onChange={(e) => patchProduct({ usage: e.target.value })}
              />
            </div>
            <div>
              <label htmlFor={`${formId}-tag`}>filtre de sélection</label>
              <input
                id={`${formId}-tag`}
                placeholder="Ex. Douceurs"
                maxLength={60}
                value={draft.tag ?? ""}
                onChange={(e) => patchProduct({ tag: e.target.value })}
              />
            </div>
          </div>
        )}
        {!core && draft.category === "fromages" && (
          <>
            <label htmlFor={`${formId}-category`}>emplacement</label>
            <select
              id={`${formId}-category`}
              value={draft.category}
              onChange={(e) => patchProduct({ category: e.target.value })}
            >
              <option value="fromages">
                Hors sélection · fiche accessible par son lien
              </option>
              <option value="autres-produits">Épicerie</option>
            </select>
          </>
        )}
        <label htmlFor={`${formId}-description`}>
          description
          <span className="catalog-field-hint">en haut de la fiche</span>
        </label>
        <textarea
          id={`${formId}-description`}
          rows={3}
          maxLength={500}
          value={draft.description ?? ""}
          onChange={(e) => patchProduct({ description: e.target.value })}
        />
        <label htmlFor={`${formId}-allergens`}>composition et allergènes</label>
        <textarea
          id={`${formId}-allergens`}
          rows={3}
          maxLength={1500}
          value={draft.allergens}
          onChange={(e) => patchProduct({ allergens: e.target.value })}
        />
        <details className="catalog-add-format">
          <summary>Référencement</summary>
          <label htmlFor={`${formId}-detail`}>
            description pour les moteurs de recherche
          </label>
          <textarea
            id={`${formId}-detail`}
            rows={3}
            maxLength={3000}
            value={draft.detail}
            onChange={(e) => patchProduct({ detail: e.target.value })}
          />
        </details>
      </section>
      <section
        hidden={panel !== "image"}
        data-editor-panel="image"
        id={`${formId}-panel-image`}
        aria-labelledby={`${formId}-tab-image`}
        role="tabpanel"
      >
        <CatalogPhotography
          draft={draft}
          report={report}
          patchProduct={patchProduct}
          upload={upload}
          formId={formId}
        />
      </section>
    </div>
  );
}
