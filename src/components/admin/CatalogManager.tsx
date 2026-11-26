import { Toast } from "../Toast";
import { productPhotos } from "../../../shared/plateau";
import "../../styles/admin-catalog.css";
import { useEffect, useRef, useState } from "react";
import { Search, Plus } from "lucide-react";
import { Dialog } from "../Dialog";
import { Photo } from "../ui";
import { isCatalogSnapshot, responseMessage } from "../../api/contracts";
import { installCatalog, type Accompaniment } from "../../../shared/catalog.ts";
import type { Product } from "../../../shared/domain/types.ts";
import { CatalogProductFields } from "./catalog/ProductFields.tsx";
import { CatalogExtraFields } from "./catalog/ExtraFields.tsx";
import {
  slug,
  priceKey,
  moneyInput,
  catalogGroups,
  productGroup,
  productStatus,
  type CatalogGroup,
  type Report,
} from "./catalog/model.ts";
export function CatalogManager({
  onSessionExpired,
  onEditingChange,
}: {
  onSessionExpired: () => void;
  onEditingChange?: (editing: boolean) => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [group, setGroup] = useState<CatalogGroup>("plateau");
  const [search, setSearch] = useState("");
  const [leave, setLeave] = useState<(() => void) | null>(null);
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
  const [notice, setNotice] = useState<number | null>(null);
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
    const result: unknown = await response.json();
    if (response.status === 401 || response.status === 403) onSessionExpired();
    if (!response.ok)
      throw Object.assign(
        new Error(responseMessage(result, "Le catalogue est indisponible.")),
        { status: response.status },
      );
    if (path === "/images") {
      if (
        !result ||
        typeof result !== "object" ||
        !("url" in result) ||
        typeof result.url !== "string"
      )
        throw new Error("La photo n’a pas pu être vérifiée.");
      return result;
    }
    if (
      !isCatalogSnapshot(result) ||
      !("images" in result) ||
      !Array.isArray(result.images) ||
      !result.images.every((image: unknown) => typeof image === "string")
    )
      throw new Error("Le catalogue n’a pas pu être vérifié.");
    return result as Report;
  }
  function selectProduct(product: Product, isNew = false) {
    setCreating(isNew);
    setKind("products");
    setGroup(productGroup(product));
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
    setGroup("extras");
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
      const nextExtra =
        result.extras.find((e) => e.id === extra?.id) ?? result.extras[0];
      const nextProduct =
        result.products.find((p) => p.id === draft?.id) ??
        result.products.find((p) => productGroup(p) === group) ??
        result.products.find((p) => p.id === "plateau") ??
        result.products[0];
      if (kind === "extras" && nextExtra) selectExtra(nextExtra);
      else if (nextProduct) selectProduct(nextProduct);
      else {
        setDraft(null);
        setExtra(null);
      }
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
  }
  function patchExtra(change: Partial<Accompaniment>) {
    setExtra((value) => (value ? { ...value, ...change } : value));
    setDirty(true);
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
    setNotice(null);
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
      setNotice(result.revision);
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
      if (!("url" in result) || typeof result.url !== "string")
        throw new Error("Photo invalide.");
      if (draft) {
        const photos = creating && !draft.photos ? [] : productPhotos(draft);
        if (photos.includes(result.url))
          throw new Error("Cette photo est déjà dans la sélection.");
        if (photos.length >= 5)
          throw new Error("Retirez une photo avant d’en ajouter une autre.");
        const next = [...photos, result.url];
        patchProduct({ photos: next, image: next[0] });
      }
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
  function navigateEditor(action: () => void) {
    if (busy || uncertain) return;
    if (dirty) setLeave(() => action);
    else action();
  }
  function chooseGroup(next: CatalogGroup) {
    setSearch("");
    if (!report) return;
    if (next === "extras") {
      const item = report.extras[0];
      if (item) selectExtra(item);
      else {
        setKind("extras");
        setGroup(next);
        setDraft(null);
        setExtra(null);
      }
    } else {
      const item = report.products.find(
        (product) => productGroup(product) === next,
      );
      if (item) selectProduct(item);
      else {
        setKind("products");
        setGroup(next);
        setDraft(null);
        setExtra(null);
      }
    }
  }
  const matches = (name: string) => slug(name).includes(slug(search));
  const singlePage = ["plateau", "raclette", "fondue"].includes(group);
  const groupProducts =
    report?.products.filter((product) => productGroup(product) === group) ?? [];
  const shownProducts = groupProducts.filter((product) =>
    matches(product.name),
  );
  const shownExtras =
    report?.extras.filter((item) => matches(item.label)) ?? [];
  const title =
    catalogGroups.find((item) => item.id === group)?.label ?? "Catalogue";
  useEffect(() => {
    if (!editing) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [editing]);
  const feedback = (
    <div className="catalog-feedback" aria-live="polite">
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
  return (
    <section className="admin-catalog catalog-workspace" aria-busy={busy}>
      {notice !== null && (
        <Toast
          key={notice}
          label="Catalogue"
          title="Modifications enregistrées"
          onDismiss={() => setNotice(null)}
        />
      )}
      {(!report || (!draft && !extra)) && feedback}
      {!report && !busy && error && (
        <button className="button" type="button" onClick={() => void load()}>
          Réessayer
        </button>
      )}
      {!report && busy && (
        <p role="status" className="catalog-loading">
          Chargement du catalogue…
        </p>
      )}
      {report && (
        <>
          <nav className="admin-catalog-tabs" aria-label="Rayons du catalogue">
            {catalogGroups
              .filter(
                (item) =>
                  item.id !== "other" ||
                  report.products.some(
                    (product) => productGroup(product) === "other",
                  ),
              )
              .map((item) => {
                const count =
                  item.id === "extras"
                    ? report.extras.length
                    : report.products.filter(
                        (product) => productGroup(product) === item.id,
                      ).length;
                return (
                  <button
                    type="button"
                    key={item.id}
                    aria-pressed={group === item.id}
                    disabled={busy || uncertain}
                    onClick={() => {
                      if (group !== item.id)
                        navigateEditor(() => chooseGroup(item.id));
                    }}
                  >
                    {item.label.toLocaleLowerCase("fr-FR")}
                    {!["plateau", "raclette", "fondue"].includes(item.id) && (
                      <span>{count}</span>
                    )}
                  </button>
                );
              })}
          </nav>
          <div
            className={`admin-catalog-layout${singlePage ? " catalog-layout-single" : ""}`}
          >
            {!singlePage && (
              <aside className="catalog-sidebar">
                <div className="catalog-list-heading">
                  <h2>{title.toLocaleLowerCase("fr-FR")}</h2>
                  {["epicerie", "extras"].includes(group) && (
                    <button
                      type="button"
                      className="catalog-create"
                      aria-label={
                        group === "extras"
                          ? "Ajouter un accompagnement"
                          : "Ajouter un produit"
                      }
                      disabled={busy || uncertain}
                      onClick={() =>
                        navigateEditor(
                          group === "extras" ? newExtra : newProduct,
                        )
                      }
                    >
                      <Plus size={17} aria-hidden="true" />
                      Ajouter
                    </button>
                  )}
                </div>
                {(groupProducts.length > 1 || group === "extras") && (
                  <div className="catalog-search">
                    <Search size={16} aria-hidden="true" />
                    <input
                      type="search"
                      aria-label="Rechercher dans le rayon"
                      placeholder="Rechercher"
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                )}
                {group === "other" && (
                  <p className="admin-catalog-help">
                    Ces fiches restent accessibles par leur lien, mais ne
                    figurent dans aucun rayon du menu client.
                  </p>
                )}
                <nav
                  className="admin-catalog-list"
                  aria-label="Articles du catalogue"
                >
                  {group === "extras"
                    ? shownExtras.map((value) => (
                        <button
                          type="button"
                          key={value.id}
                          disabled={busy || uncertain}
                          aria-pressed={value.id === extra?.id && !creating}
                          onClick={() => {
                            if (creating || value.id !== extra?.id)
                              navigateEditor(() => selectExtra(value));
                          }}
                        >
                          <span className="catalog-list-copy">
                            <span>{value.label}</span>
                            <small>
                              {value.available ? "Disponible" : "Indisponible"}
                            </small>
                          </span>
                        </button>
                      ))
                    : shownProducts.map((product) => (
                        <button
                          type="button"
                          key={product.id}
                          disabled={busy || uncertain}
                          aria-pressed={product.id === draft?.id && !creating}
                          onClick={() => {
                            if (creating || product.id !== draft?.id)
                              navigateEditor(() => selectProduct(product));
                          }}
                        >
                          <Photo name={product.image} alt="" />
                          <span className="catalog-list-copy">
                            <span>{product.name}</span>
                            <small data-status={productStatus(product)}>
                              {productStatus(product)}
                            </small>
                          </span>
                        </button>
                      ))}
                  {!(group === "extras" ? shownExtras : shownProducts)
                    .length && (
                    <p className="catalog-list-empty">
                      {search
                        ? "Aucun résultat."
                        : "Aucun article dans ce rayon."}
                    </p>
                  )}
                </nav>
              </aside>
            )}
            {draft || extra ? (
              <form
                className="admin-catalog-editor"
                onSubmit={(event) => {
                  event.preventDefault();
                  void save();
                }}
              >
                <header className="catalog-editor-heading">
                  <div>
                    {creating && (
                      <span className="catalog-editor-location">Création</span>
                    )}
                    <h3>
                      {draft
                        ? creating
                          ? "nouveau produit"
                          : ["plateau", "raclette", "fondue"].includes(draft.id)
                            ? title.toLocaleLowerCase("fr-FR")
                            : draft.name
                        : creating
                          ? "nouvel accompagnement"
                          : extra?.label}
                    </h3>
                  </div>
                  <div className="admin-catalog-actions">
                    <div>
                      <button
                        className="button"
                        type="submit"
                        disabled={busy || stale || (!dirty && !uncertain)}
                        aria-label={
                          busy
                            ? "Enregistrement…"
                            : uncertain
                              ? "Vérifier l’enregistrement"
                              : "Enregistrer les modifications"
                        }
                      >
                        <span className="catalog-action-full">
                          {busy
                            ? "Enregistrement…"
                            : uncertain
                              ? "Vérifier l’enregistrement"
                              : "Enregistrer les modifications"}
                        </span>
                        <span
                          className="catalog-action-compact"
                          aria-hidden="true"
                        >
                          {busy
                            ? "enregistrement…"
                            : uncertain
                              ? "vérifier"
                              : "enregistrer"}
                        </span>
                      </button>
                      {dirty && !uncertain && (
                        <button
                          type="button"
                          className="text-link"
                          disabled={busy}
                          onClick={() => void load(true)}
                          aria-label={
                            stale
                              ? "Actualiser et abandonner les modifications"
                              : "Annuler les modifications"
                          }
                        >
                          <span className="catalog-action-full">
                            {stale
                              ? "Actualiser et abandonner les modifications"
                              : "Annuler les modifications"}
                          </span>
                          <span
                            className="catalog-action-compact"
                            aria-hidden="true"
                          >
                            {stale ? "actualiser" : "annuler"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </header>
                <div className="catalog-save-state">
                  {!error &&
                    (uncertain
                      ? "Enregistrement à vérifier"
                      : stale
                        ? "Une version plus récente existe"
                        : null)}
                  {feedback}
                </div>
                <fieldset disabled={disabled}>
                  {draft && (
                    <CatalogProductFields
                      key={creating ? "new-product" : draft.id}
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
              </form>
            ) : (
              <div className="catalog-editor-empty">
                <h3>Votre rayon est prêt</h3>
                <p>
                  Ajoutez votre premier{" "}
                  {group === "extras" ? "accompagnement" : "produit"}.
                </p>
              </div>
            )}
          </div>
        </>
      )}
      {leave && (
        <Dialog
          label="Modifications non enregistrées"
          onClose={() => setLeave(null)}
          className="catalog-discard-dialog"
        >
          <h2>Garder vos modifications ?</h2>
          <p>
            Enregistrez-les avant de changer d’article, ou abandonnez ce
            brouillon.
          </p>
          <div>
            <button
              type="button"
              className="button"
              onClick={() => setLeave(null)}
            >
              Continuer l’édition
            </button>
            <button
              type="button"
              className="text-link"
              onClick={() => {
                const action = leave;
                setLeave(null);
                setDirty(false);
                action();
              }}
            >
              Abandonner les modifications
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
