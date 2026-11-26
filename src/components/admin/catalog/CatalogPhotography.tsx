import { ArrowLeft, ArrowRight } from "lucide-react";
import { CatalogSection } from "./CatalogSection";
import { Photo } from "../../ui";
import type { Product } from "../../../../shared/domain/types";
import { productPhotos } from "../../../../shared/plateau";
import type { Report } from "./model";

export function CatalogPhotography({
  draft,
  report,
  patchProduct,
  upload,
  formId,
}: {
  draft: Product;
  report: Report;
  patchProduct: (change: Partial<Product>) => void;
  upload: (file: File) => Promise<void>;
  formId: string;
}) {
  const photos = productPhotos(draft);
  function update(photos: string[]) {
    patchProduct({ photos, image: photos[0] });
  }
  function move(index: number, direction: number) {
    const next = [...photos];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    update(next);
  }
  return (
    <>
      <CatalogSection title="vos photographies">
        De 1 à 5 photos, dans l’ordre du diaporama. La première est la photo
        principale.
      </CatalogSection>
      <ol className="catalog-photo-order">
        {photos.map((photo, index) => (
          <li key={photo}>
            <Photo
              name={photo}
              alt={`Photo ${index + 1} de ${draft.name}`}
              loading="eager"
            />
            <div>
              <strong>{index === 0 ? "1 · principale" : index + 1}</strong>
              <div className="catalog-photo-tools">
                <button
                  type="button"
                  className="catalog-photo-move"
                  aria-label="Avancer"
                  title="Déplacer la photo vers la gauche"
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ArrowLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="catalog-photo-move"
                  aria-label="Reculer"
                  title="Déplacer la photo vers la droite"
                  disabled={index === photos.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ArrowRight size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="text-link"
                  disabled={photos.length === 1}
                  onClick={() => update(photos.filter((_, i) => i !== index))}
                >
                  Retirer
                </button>
              </div>
            </div>
          </li>
        ))}
      </ol>
      <label htmlFor={`${formId}-upload`}>Importer une photo</label>
      <input
        id={`${formId}-upload`}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={photos.length >= 5}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
          event.target.value = "";
        }}
      />
      <p className="admin-catalog-help">
        {photos.length === 5
          ? "5 photos sélectionnées. Retirez une photo pour en ajouter une autre."
          : "JPEG, PNG ou WebP · 20 Mo maximum. L’image est optimisée à l’import."}
      </p>
      <h4>ajouter depuis la bibliothèque</h4>
      <div
        className="catalog-image-library"
        role="group"
        aria-label="Photographies disponibles"
      >
        {report.images.map((image) => (
          <button
            key={image}
            type="button"
            aria-label={`Ajouter ${image}`}
            disabled={photos.includes(image) || photos.length >= 5}
            aria-pressed={photos.includes(image)}
            onClick={() => update([...photos, image])}
          >
            <Photo name={image} alt="" loading="eager" />
          </button>
        ))}
      </div>
    </>
  );
}
