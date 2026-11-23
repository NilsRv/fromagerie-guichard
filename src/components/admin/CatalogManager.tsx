import { useEffect, useRef, useState } from "react";
import { installCatalog, type Accompaniment } from "../../../shared/catalog.ts";
import type { Product } from "../../../shared/domain/types.ts";
import { CatalogProductFields } from "./catalog/ProductFields.tsx";
import { CatalogExtraFields } from "./catalog/ExtraFields.tsx";
import { slug, priceKey, moneyInput, type Report } from "./catalog/model.ts";
export function CatalogManager({
  onSessionExpired,
  onEditingChange,
}: {
  onSessionExpired: () => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [kind, setKind] = useState<"products" | "extras">("products");
  const [draft, setDraft] = useState<Product | null>(null);
  const [extra, setExtra] = useState<Accompaniment | null>(null);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [perKg, setPerKg] = useState("");
  const [portion, setPortion] = useState("250");
  const [extraPrice, setExtraPrice] = useState("");
  const [optionText, setOptionText] = useState("");
  const [peopleText, setPeopleText] = useState("");
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [creating, setCreating] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [stale, setStale] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const active = useRef(false);
  const pending = useRef<{ id: string; kind: string; body: unknown } | null>(
    null,
  );
  const formId = "catalog-editor";
  useEffect(() => {
    onEditingChange?.(dirty || uncertain);
    return () => onEditingChange?.(false);
  }, [dirty, uncertain, onEditingChange]);
  async function request(path = "", options: RequestInit = {}) {
    const response = await fetch(`/api/admin/catalog${path}`, {
      ...options,
      signal: AbortSignal.timeout(15_000),
    });
    const result = await response.json();
    if (response.status === 401 || response.status === 403) onSessionExpired();
    if (!response.ok)
      throw Object.assign(
        new Error(result.message ?? "Le catalogue est indisponible."),
        { status: response.status },
      );
    return result;
  }
  function selectProduct(product: Product, isNew = false) {
    setCreating(isNew);
    setKind("products");
    setDraft(structuredClone(product));
    setExtra(null);
    setPrices(
      Object.fromEntries(
        product.options.flatMap((option) =>
          (product.peopleOptions ?? [0]).map((count) => [
            priceKey(option, count),
            String(
              product.pricesByPeople?.[option]?.[count] ??
                product.prices?.[option] ??
                0,
            ),
          ]),
        ),
      ),
    );
    setPerKg(
      product.pricePerKg === undefined ? "" : String(product.pricePerKg),
    );
    setPortion(String(product.portionGrams ?? 250));
    setDirty(false);
    setOptionText("");
    setPeopleText("");
    setError("");
    setStale(false);
    setUncertain(false);
    pending.current = null;
  }
  function selectExtra(value: Accompaniment, isNew = false) {
    setCreating(isNew);
    setKind("extras");
    setExtra({
      ...structuredClone(value),
      available: value.enabled ?? value.available,
    });
    setDraft(null);
    setExtraPrice(value.price === undefined ? "" : String(value.price));
    setDirty(false);
    setError("");
    setStale(false);
    setUncertain(false);
    pending.current = null;
  }
  async function load(discard = false) {
    if (active.current) return;
    if (dirty && !discard) {
      setError("Enregistrez ou annulez vos modifications avant d’actualiser.");
      return;
    }
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const result = (await request()) as Report;
      setReport(result);
      installCatalog(result);
      setDirty(false);
      setStale(false);
      setUncertain(false);
      pending.current = null;
      if (kind === "extras" && extra)
        selectExtra(
          result.extras.find((e) => e.id === extra.id) ?? result.extras[0],
        );
      else
        selectProduct(
          result.products.find((p) => p.id === draft?.id) ?? result.products[0],
        );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Chargement impossible.");
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void load();
    });
    return () => {
      cancelled = true;
    };
  }, []);
  function patchProduct(change: Partial<Product>) {
    setDraft((value) => (value ? { ...value, ...change } : value));
    setDirty(true);
    setNotice("");
  }
  function patchExtra(change: Partial<Accompaniment>) {
    setExtra((value) => (value ? { ...value, ...change } : value));
    setDirty(true);
    setNotice("");
  }
  function newProduct() {
    selectProduct(
      {
        id: "",
        category: "autres-produits",
        name: "",
        description: "",
        detail: "",
        allergens: "",
        usage: "",
        tag: "",
        image: "autres.webp",
        options: ["1 pièce"],
        prices: { "1 pièce": 0 },
        active: false,
        available: true,
      },
      true,
    );
    setDirty(true);
  }
  function newExtra() {
    selectExtra(
      {
        id: "",
        label: "",
        detail: "",
        compatibleProducts: ["plateau"],
        available: true,
      },
      true,
    );
    setDirty(true);
  }
  async function save() {
    if (active.current || !report || stale) return;
    if (!pending.current) {
      const data =
        kind === "products" && draft
          ? {
              ...draft,
              id: draft.id || slug(draft.name),
              ...(draft.id === "raclette"
                ? { portionGrams: Number(portion) }
                : {}),
              pricePerKg: perKg.trim() ? moneyInput(perKg) : undefined,
              ...(draft.peopleOptions
                ? {
                    pricesByPeople: Object.fromEntries(
                      draft.options.map((option) => [
                        option,
                        Object.fromEntries(
                          draft.peopleOptions!.map((count) => [
                            count,
                            moneyInput(prices[priceKey(option, count)] ?? ""),
                          ]),
                        ),
                      ]),
                    ),
                  }
                : {
                    prices: Object.fromEntries(
                      draft.options.map((option) => [
                        option,
                        moneyInput(prices[priceKey(option)] ?? ""),
                      ]),
                    ),
                  }),
            }
          : extra
            ? {
                ...extra,
                id: extra.id || slug(extra.label),
                price: extraPrice.trim() ? moneyInput(extraPrice) : undefined,
              }
            : null;
      if (!data) return;
      pending.current = {
        id: data.id,
        kind,
        body: {
          revision: report.revision,
          create: creating,
          requestId: crypto.randomUUID(),
          data,
        },
      };
    }
    active.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const task = pending.current;
      const result = (await request(`/${task.kind}/${task.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(task.body),
      })) as Report;
      setReport(result);
      installCatalog(result);
      if (task.kind === "products")
        selectProduct(result.products.find((p) => p.id === task.id)!);
      else selectExtra(result.extras.find((e) => e.id === task.id)!);
      setNotice("Modifications enregistrées et appliquées au catalogue.");
    } catch (e) {
      const status = e instanceof Error && "status" in e ? Number(e.status) : 0;
      if (status >= 400 && status < 500) {
        pending.current = null;
        setUncertain(false);
        if (status === 409) setStale(true);
      } else setUncertain(true);
      setError(
        `${e instanceof Error ? e.message : "Enregistrement interrompu."}${!status ? " Réessayez le même enregistrement pour vérifier son résultat." : ""}`,
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  async function upload(file: File) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    const url = URL.createObjectURL(file);
    try {
      if (file.size > 20_000_000)
        throw new Error("Choisissez une photo de moins de 20 Mo.");
      const image = new Image();
      image.src = url;
      await image.decode();
      const ratio = Math.min(1, 1600 / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.width * ratio));
      canvas.height = Math.max(1, Math.round(image.height * ratio));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Impossible de préparer la photo.");
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let blob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (value) =>
            value
              ? resolve(value)
              : reject(new Error("Impossible de convertir cette photo.")),
          "image/webp",
          0.85,
        ),
      );
      // Safari can decode WebP without providing a WebP canvas encoder.
      if (blob.type !== "image/webp" || blob.size > 1_500_000) {
        context.globalCompositeOperation = "destination-over";
        context.fillStyle = "#f3f2e9";
        context.fillRect(0, 0, canvas.width, canvas.height);
        blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (value) =>
              value
                ? resolve(value)
                : reject(new Error("Impossible de préparer la photo.")),
            "image/jpeg",
            0.85,
          ),
        );
      }
      if (blob.size > 1_500_000)
        throw new Error(
          "Cette photo est trop volumineuse. Choisissez une image plus légère.",
        );
      const result = await request("/images", {
        method: "POST",
        headers: { "Content-Type": blob.type },
        body: blob,
      });
      patchProduct({ image: result.url });
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Choisissez une photo JPEG, PNG ou WebP lisible.",
      );
    } finally {
      URL.revokeObjectURL(url);
      active.current = false;
      setBusy(false);
    }
  }
  const editing = dirty || uncertain;
  const disabled = busy || uncertain || stale;
  const exists = !creating;
  function addOption() {
    if (!draft) return;
    const value = optionText.trim();
    if (!value || draft.options.includes(value)) {
      setError("Indiquez un nouveau format distinct.");
      return;
    }
    patchProduct({ options: [...draft.options, value] });
    setOptionText("");
  }
  function addPeople() {
    if (!draft) return;
    const count = Number(peopleText);
    if (
      !Number.isInteger(count) ||
      count < 1 ||
      count > 20 ||
      draft.peopleOptions?.includes(count)
    ) {
      setError("Choisissez un nombre distinct entre 1 et 20.");
      return;
    }
    patchProduct({
      peopleOptions: [...(draft.peopleOptions ?? []), count].sort(
        (a, b) => a - b,
      ),
    });
    setPeopleText("");
  }
  return (
    <section className="admin-catalog" aria-busy={busy}>
      <div className="admin-pickup-heading">
        <div>
          <h2>votre catalogue</h2>
          <p>
            Les prix et disponibilités enregistrés s’appliquent aux nouvelles
            commandes.
          </p>
        </div>
        <button
          type="button"
          className="text-link"
          disabled={busy || uncertain}
          onClick={() => void load()}
        >
          Actualiser le catalogue
        </button>
      </div>
      {report && (
        <>
          <div className="admin-catalog-tabs">
            <button
              type="button"
              aria-pressed={kind === "products"}
              disabled={busy || editing}
              onClick={() => selectProduct(report.products[0])}
            >
              Produits
            </button>
            <button
              type="button"
              aria-pressed={kind === "extras"}
              disabled={busy || editing}
              onClick={() => selectExtra(report.extras[0])}
            >
              Accompagnements
            </button>
            <button
              className="text-link"
              type="button"
              disabled={busy || editing}
              onClick={kind === "products" ? newProduct : newExtra}
            >
              {kind === "products"
                ? "Ajouter un produit"
                : "Ajouter un accompagnement"}
            </button>
          </div>
          <div className="admin-catalog-layout">
            <nav
              className="admin-catalog-list"
              aria-label="Articles du catalogue"
            >
              {kind === "products"
                ? report.products.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      disabled={busy || editing}
                      aria-pressed={p.id === draft?.id}
                      onClick={() => selectProduct(p)}
                    >
                      <span>{p.name}</span>
                      <small>
                        {p.active === false
                          ? "Masqué"
                          : p.available === false
                            ? "En rupture"
                            : "Disponible"}
                      </small>
                    </button>
                  ))
                : report.extras.map((value) => (
                    <button
                      type="button"
                      key={value.id}
                      disabled={busy || editing}
                      aria-pressed={value.id === extra?.id}
                      onClick={() => selectExtra(value)}
                    >
                      <span>{value.label}</span>
                      <small>
                        {value.available ? "Disponible" : "Indisponible"}
                      </small>
                    </button>
                  ))}
            </nav>
            <form
              className="admin-catalog-editor"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <fieldset disabled={disabled}>
                {draft && (
                  <CatalogProductFields
                    draft={draft}
                    exists={exists}
                    formId={formId}
                    report={report}
                    patchProduct={patchProduct}
                    portion={portion}
                    setPortion={setPortion}
                    perKg={perKg}
                    setPerKg={setPerKg}
                    prices={prices}
                    setPrices={setPrices}
                    setDirty={setDirty}
                    optionText={optionText}
                    setOptionText={setOptionText}
                    peopleText={peopleText}
                    setPeopleText={setPeopleText}
                    addOption={addOption}
                    addPeople={addPeople}
                    upload={upload}
                  />
                )}
                {extra && (
                  <CatalogExtraFields
                    extra={extra}
                    exists={exists}
                    formId={formId}
                    report={report}
                    patchExtra={patchExtra}
                    extraPrice={extraPrice}
                    setExtraPrice={setExtraPrice}
                    setDirty={setDirty}
                  />
                )}
              </fieldset>
              <div className="admin-catalog-actions">
                <button
                  className="button"
                  type="submit"
                  disabled={busy || stale || (!dirty && !uncertain)}
                >
                  {busy
                    ? "Enregistrement…"
                    : uncertain
                      ? "Vérifier l’enregistrement"
                      : "Enregistrer les modifications"}
                </button>
                {dirty && !uncertain && (
                  <button
                    type="button"
                    className="text-link"
                    disabled={busy}
                    onClick={() => void load(true)}
                  >
                    {stale
                      ? "Actualiser et abandonner les modifications"
                      : "Annuler les modifications"}
                  </button>
                )}
              </div>
            </form>
          </div>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
