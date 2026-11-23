import type { Accompaniment } from "../../../../shared/catalog.ts";
import { slug, type Report } from "./model.ts";
interface Props {
  extra: Accompaniment;
  exists: boolean;
  formId: string;
  report: Report;
  patchExtra: (change: Partial<Accompaniment>) => void;
  extraPrice: string;
  setExtraPrice: (value: string) => void;
  setDirty: (value: boolean) => void;
}
export function CatalogExtraFields({
  extra,
  exists,
  formId,
  report,
  patchExtra,
  extraPrice,
  setExtraPrice,
  setDirty,
}: Props) {
  return (
    <>
      <h3>{exists ? extra.label : "nouvel accompagnement"}</h3>
      <label htmlFor={`${formId}-label`}>nom</label>
      <input
        id={`${formId}-label`}
        required
        maxLength={120}
        value={extra.label}
        onChange={(e) => patchExtra({ label: e.target.value })}
      />
      {!exists && (
        <>
          <label htmlFor={`${formId}-extra-id`}>référence</label>
          <input
            id={`${formId}-extra-id`}
            maxLength={60}
            placeholder={slug(extra.label)}
            pattern="[a-z0-9][a-z0-9-]{1,59}"
            value={extra.id}
            onChange={(e) => patchExtra({ id: e.target.value })}
          />
        </>
      )}
      <label htmlFor={`${formId}-extra-detail`}>précision affichée</label>
      <textarea
        id={`${formId}-extra-detail`}
        maxLength={300}
        rows={2}
        value={extra.detail}
        onChange={(e) => patchExtra({ detail: e.target.value })}
      />
      <label htmlFor={`${formId}-binding`}>produit associé · facultatif</label>
      <select
        id={`${formId}-binding`}
        value={extra.productId ?? ""}
        onChange={(e) => patchExtra({ productId: e.target.value || undefined })}
      >
        <option value="">Tarif indépendant</option>
        {report.products
          .filter((p) => !p.peopleOptions && !p.portionGrams)
          .map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
      </select>
      {extra.productId ? (
        <p className="admin-catalog-help">
          Le prix et la disponibilité suivent le premier format du produit
          associé.
        </p>
      ) : (
        <>
          <label htmlFor={`${formId}-extra-price`}>
            supplément (€) · vide si à confirmer
          </label>
          <input
            id={`${formId}-extra-price`}
            inputMode="decimal"
            value={extraPrice}
            onChange={(e) => {
              setExtraPrice(e.target.value);
              setDirty(true);
            }}
          />
        </>
      )}
      <h4>proposer avec</h4>
      <div className="admin-catalog-checks">
        {[
          ["plateau", "Plateaux"],
          ["raclette", "Raclettes"],
          ["fondue", "Fondues"],
        ].map(([id, label]) => (
          <label key={id}>
            <input
              type="checkbox"
              checked={extra.compatibleProducts.includes(id)}
              onChange={(e) =>
                patchExtra({
                  compatibleProducts: e.target.checked
                    ? [...extra.compatibleProducts, id]
                    : extra.compatibleProducts.filter((value) => value !== id),
                })
              }
            />
            {label}
          </label>
        ))}
      </div>
      <label className="admin-catalog-toggle">
        <input
          type="checkbox"
          checked={extra.available}
          onChange={(e) => patchExtra({ available: e.target.checked })}
        />
        Accompagnement disponible
      </label>
    </>
  );
}
