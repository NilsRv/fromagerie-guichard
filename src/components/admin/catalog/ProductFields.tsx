import type { Product } from "../../../../shared/domain/types.ts";
import { Photo } from "../../ui";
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
export function CatalogProductFields({
  draft,
  exists,
  formId,
  report,
  patchProduct,
  portion,
  setPortion,
  perKg,
  setPerKg,
  prices,
  setPrices,
  setDirty,
  optionText,
  setOptionText,
  peopleText,
  setPeopleText,
  addOption,
  addPeople,
  upload,
}: Props) {
  return (
    <>
      <h3>{exists ? draft.name : "nouveau produit"}</h3>
      <label htmlFor={`${formId}-name`}>nom</label>
      <input
        id={`${formId}-name`}
        required
        maxLength={120}
        value={draft.name}
        onChange={(e) => patchProduct({ name: e.target.value })}
      />
      {!exists && (
        <>
          <label htmlFor={`${formId}-id`}>référence</label>
          <input
            id={`${formId}-id`}
            placeholder={slug(draft.name)}
            maxLength={60}
            pattern="[a-z0-9][a-z0-9-]{1,59}"
            value={draft.id}
            onChange={(e) => patchProduct({ id: e.target.value })}
          />
        </>
      )}
      {!["plateau", "raclette", "fondue"].includes(draft.id) && (
        <>
          <label htmlFor={`${formId}-category`}>catégorie</label>
          <select
            id={`${formId}-category`}
            value={draft.category}
            onChange={(e) => patchProduct({ category: e.target.value })}
          >
            <option value="autres-produits">Épicerie</option>
            {exists &&
              report.products.find((p) => p.id === draft.id)?.category ===
                "fromages" && (
                <option value="fromages">Fromages · fiche existante</option>
              )}
          </select>
        </>
      )}
      <div className="admin-catalog-checks">
        <label>
          <input
            type="checkbox"
            checked={draft.active !== false}
            onChange={(e) => patchProduct({ active: e.target.checked })}
          />
          Afficher dans la sélection
        </label>
        <label>
          <input
            type="checkbox"
            checked={draft.available !== false}
            onChange={(e) => patchProduct({ available: e.target.checked })}
          />
          Disponible à la commande
        </label>
      </div>
      <label htmlFor={`${formId}-description`}>description</label>
      <textarea
        id={`${formId}-description`}
        rows={2}
        maxLength={500}
        value={draft.description ?? ""}
        onChange={(e) => patchProduct({ description: e.target.value })}
      />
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
      <label htmlFor={`${formId}-allergens`}>composition et allergènes</label>
      <textarea
        id={`${formId}-allergens`}
        rows={2}
        maxLength={1500}
        value={draft.allergens}
        onChange={(e) => patchProduct({ allergens: e.target.value })}
      />
      <div className="admin-catalog-two">
        <div>
          <label htmlFor={`${formId}-usage`}>sous-titre de carte</label>
          <input
            id={`${formId}-usage`}
            maxLength={160}
            value={draft.usage ?? ""}
            onChange={(e) => patchProduct({ usage: e.target.value })}
          />
        </div>
        <div>
          <label htmlFor={`${formId}-tag`}>filtre de sélection</label>
          <input
            id={`${formId}-tag`}
            maxLength={60}
            value={draft.tag ?? ""}
            onChange={(e) => patchProduct({ tag: e.target.value })}
          />
        </div>
      </div>
      <h4>photographie</h4>
      <Photo
        name={draft.image}
        alt={`Aperçu de ${draft.name}`}
        className="admin-catalog-image"
      />
      <label htmlFor={`${formId}-image`}>bibliothèque</label>
      <select
        id={`${formId}-image`}
        value={draft.image}
        onChange={(e) => patchProduct({ image: e.target.value })}
      >
        {draft.image.startsWith("/api/") && (
          <option value={draft.image}>Photo importée</option>
        )}
        {report.images.map((image) => (
          <option value={image} key={image}>
            {image.replace(".webp", "").replaceAll("-", " ")}
          </option>
        ))}
      </select>
      <label htmlFor={`${formId}-upload`}>importer une photo</label>
      <input
        id={`${formId}-upload`}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
          e.target.value = "";
        }}
      />
      <h4>formats et tarifs</h4>
      <p className="admin-catalog-help">
        Conservez les formats existants et désactivez ceux qui ne sont plus
        proposés.
      </p>
      {draft.id === "raclette" && (
        <>
          <label htmlFor={`${formId}-portion`}>poids d’une portion (g)</label>
          <input
            id={`${formId}-portion`}
            type="number"
            min={50}
            max={1000}
            step={1}
            value={portion}
            onChange={(e) => {
              setPortion(e.target.value);
              setDirty(true);
            }}
          />
        </>
      )}
      {!["plateau", "raclette", "fondue"].includes(draft.id) && (
        <>
          <label htmlFor={`${formId}-kg`}>
            prix au kilo affiché · facultatif
          </label>
          <input
            id={`${formId}-kg`}
            inputMode="decimal"
            value={perKg}
            onChange={(e) => {
              setPerKg(e.target.value);
              setDirty(true);
            }}
          />
          <p className="admin-catalog-help">
            Les tarifs des formats ci-dessous sont les montants facturés.
          </p>
        </>
      )}
      {draft.options.map((option) => (
        <section className="admin-catalog-variant" key={option}>
          <h5>{option}</h5>
          {(draft.peopleOptions ?? [0]).map((count) => {
            const available = count
              ? !draft.unavailablePeople?.[option]?.includes(count) &&
                !draft.unavailableOptions?.includes(option)
              : !draft.unavailableOptions?.includes(option);
            return (
              <div className="admin-catalog-price-row" key={count}>
                <label>
                  <span>
                    {count ? `${count} personnes · prix (€)` : "prix (€)"}
                  </span>
                  <input
                    inputMode="decimal"
                    required
                    value={prices[priceKey(option, count)] ?? ""}
                    onChange={(e) => {
                      setPrices({
                        ...prices,
                        [priceKey(option, count)]: e.target.value,
                      });
                      setDirty(true);
                    }}
                  />
                </label>
                <label className="admin-catalog-toggle">
                  <input
                    type="checkbox"
                    checked={available}
                    onChange={(e) => {
                      if (count) {
                        const disabledCounts =
                          draft.unavailablePeople?.[option] ?? [];
                        patchProduct({
                          unavailableOptions: draft.unavailableOptions?.filter(
                            (value) => value !== option,
                          ),
                          unavailablePeople: {
                            ...draft.unavailablePeople,
                            [option]: e.target.checked
                              ? disabledCounts.filter((n) => n !== count)
                              : [...disabledCounts, count],
                          },
                        });
                      } else
                        patchProduct({
                          unavailableOptions: e.target.checked
                            ? draft.unavailableOptions?.filter(
                                (value) => value !== option,
                              )
                            : [...(draft.unavailableOptions ?? []), option],
                        });
                    }}
                  />
                  Disponible
                </label>
              </div>
            );
          })}
          {draft.peopleOptions && (
            <label>
              composition
              <textarea
                maxLength={500}
                rows={2}
                value={draft.compositions?.[option] ?? ""}
                onChange={(e) =>
                  patchProduct({
                    compositions: {
                      ...draft.compositions,
                      [option]: e.target.value,
                    },
                  })
                }
              />
            </label>
          )}
          {!draft.peopleOptions && (
            <label>
              poids indicatif · facultatif
              <input
                maxLength={100}
                value={draft.weightLabels?.[option] ?? ""}
                onChange={(e) =>
                  patchProduct({
                    weightLabels: {
                      ...draft.weightLabels,
                      [option]: e.target.value,
                    },
                  })
                }
              />
            </label>
          )}
        </section>
      ))}
      <div className="admin-catalog-add-row">
        <input
          aria-label="Nouveau format ou variété"
          maxLength={60}
          placeholder="Nouveau format ou variété"
          value={optionText}
          onChange={(e) => setOptionText(e.target.value)}
        />
        <button className="text-link" type="button" onClick={addOption}>
          Ajouter
        </button>
      </div>
      {draft.peopleOptions && (
        <>
          <h4>poids par nombre de convives</h4>
          {draft.peopleOptions.map((count) => (
            <label key={count}>
              {count} personnes
              <input
                maxLength={100}
                value={draft.weightLabels?.[count] ?? ""}
                onChange={(e) =>
                  patchProduct({
                    weightLabels: {
                      ...draft.weightLabels,
                      [count]: e.target.value,
                    },
                  })
                }
              />
            </label>
          ))}
          <div className="admin-catalog-add-row">
            <input
              type="number"
              min={1}
              max={20}
              aria-label="Nouveau nombre de convives"
              placeholder="Nombre de convives"
              value={peopleText}
              onChange={(e) => setPeopleText(e.target.value)}
            />
            <button type="button" className="text-link" onClick={addPeople}>
              Ajouter
            </button>
          </div>
        </>
      )}
    </>
  );
}
