import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface Voucher {
  id: string;
  label: string;
  code: string | null;
  initial: number;
  balance: number;
  reserved: number;
  state: string;
  issuedAt: string;
  expiresAt: string;
  sourceReference: string | null;
}
interface Promotion {
  id: string;
  code: string;
  label: string;
  kind: "fixed" | "percent";
  value: number;
  minimumCents: number;
  startsAt: string;
  expiresAt: string;
  maxUses: number | null;
  enabled: boolean;
  revision: number;
  uses: number;
}
interface Report {
  vouchers: Voucher[];
  promotions: Promotion[];
}
interface Movement {
  kind?: string;
  amountCents?: number;
  discountCents?: number;
  createdAt: string;
  reference: string | null;
}
type Draft = {
  id?: string;
  revision?: number;
  code: string;
  label: string;
  kind: "fixed" | "percent";
  value: string;
  minimum: string;
  startsAt: string;
  expiresAt: string;
  maxUses: string;
  enabled: boolean;
};
const money = (value: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(
    value,
  );
const dateLabel = (value: string) =>
  new Date(value).toLocaleDateString("fr-FR");
const localDate = (value: Date) =>
  new Date(value.getTime() - value.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const newDraft = (): Draft => {
  const now = new Date(),
    end = new Date(now);
  end.setMonth(end.getMonth() + 12);
  return {
    code: "",
    label: "",
    kind: "percent",
    value: "",
    minimum: "0",
    startsAt: localDate(now),
    expiresAt: localDate(end),
    maxUses: "",
    enabled: true,
  };
};
const number = (value: string) =>
  value.trim() === "" ? NaN : Number(value.replace(",", "."));
const movementNames: Record<string, string> = {
  issued: "Émission",
  reserved: "Réservation",
  released: "Réservation libérée",
  consumed: "Utilisation",
  restored: "Solde restitué",
};
export function BenefitsManager({
  onSessionExpired,
  onEditingChange,
}: {
  onSessionExpired: () => void;
  onEditingChange: (editing: boolean) => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [kind, setKind] = useState<"vouchers" | "promotions">("vouchers");
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState<Draft>(newDraft);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [issuedCode, setIssuedCode] = useState("");
  const [history, setHistory] = useState<Movement[]>([]);
  const [query, setQuery] = useState("");
  const active = useRef(false);
  const pending = useRef<{ action: string; body: unknown } | null>(null);
  useEffect(() => {
    onEditingChange(dirty || uncertain || busy);
    return () => onEditingChange(false);
  }, [dirty, uncertain, busy, onEditingChange]);
  async function request(path = "", options: RequestInit = {}) {
    const response = await fetch(`/api/admin/benefits${path}`, {
      ...options,
      signal: AbortSignal.timeout(15000),
    });
    const data = await response.json();
    if (response.status === 401 || response.status === 403) onSessionExpired();
    if (!response.ok)
      throw Object.assign(
        new Error(data.message ?? "Cette opération n’a pas pu être effectuée."),
        { status: response.status },
      );
    return data;
  }
  async function load() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      setReport(await request());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  useEffect(() => {
    if (!selected) {
      setHistory([]);
      return;
    }
    let cancelled = false;
    setHistory([]);
    request(`/${kind}/${selected}/history`)
      .then((value) => {
        if (!cancelled) setHistory(value);
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      });
    return () => {
      cancelled = true;
    };
  }, [selected, kind, report]);
  function choose(row?: Voucher | Promotion) {
    setSelected(row?.id ?? null);
    setCreating(!row);
    setDirty(false);
    setError("");
    setNotice("");
    setIssuedCode("");
    if (row && "kind" in row)
      setDraft({
        id: row.id,
        revision: row.revision,
        code: row.code,
        label: row.label,
        kind: row.kind,
        value: String(row.kind === "fixed" ? row.value / 100 : row.value),
        minimum: String(row.minimumCents / 100),
        startsAt: localDate(new Date(row.startsAt)),
        expiresAt: localDate(new Date(row.expiresAt)),
        maxUses: String(row.maxUses ?? ""),
        enabled: row.enabled,
      });
    else setDraft(newDraft());
  }
  function edit(key: keyof Draft, value: string | boolean) {
    setDraft((previous) => ({ ...previous, [key]: value }));
    setDirty(true);
    setError("");
  }
  async function mutate(action: string, body: Record<string, unknown>) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    pending.current ??= {
      action,
      body: { ...body, requestId: crypto.randomUUID() },
    };
    try {
      const saved = await request(`/${pending.current.action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pending.current.body),
      });
      pending.current = null;
      setUncertain(false);
      setDirty(false);
      setCreating(false);
      setSelected(null);
      if (saved.code) setIssuedCode(saved.code);
      setNotice(
        saved.code
          ? "Bon créé. Copiez son code pour le transmettre au client."
          : "Modification enregistrée.",
      );
      setReport(await request());
    } catch (e) {
      const failure = e as Error & { status?: number };
      if (pending.current && (!failure.status || failure.status >= 500)) {
        setUncertain(true);
        setError(
          "La réponse n’a pas été reçue. Vérifiez l’enregistrement : la même opération sera reprise sans doublon.",
        );
      } else {
        pending.current = null;
        setUncertain(false);
        setError(failure.message);
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (uncertain && pending.current) {
      void mutate(pending.current.action, {});
      return;
    }
    const expiry = new Date(draft.expiresAt);
    if (!Number.isFinite(expiry.getTime())) {
      setError("Indiquez une date de fin valide.");
      return;
    }
    if (kind === "vouchers")
      void mutate("issue", {
        label: draft.label,
        amount: number(draft.value),
        expiresAt: expiry.toISOString(),
      });
    else {
      const start = new Date(draft.startsAt);
      if (!Number.isFinite(start.getTime())) {
        setError("Indiquez une date de début valide.");
        return;
      }
      void mutate("promotion", {
        ...draft,
        value: number(draft.value),
        minimum: number(draft.minimum),
        maxUses: draft.maxUses.trim() ? number(draft.maxUses) : null,
        startsAt: start.toISOString(),
        expiresAt: expiry.toISOString(),
      });
    }
  }
  const locked = busy || uncertain;
  const voucher = report?.vouchers.find((v) => v.id === selected);
  const list = (report?.[kind] ?? []).filter((row) =>
    `${row.label} ${row.code ?? ""} ${"sourceReference" in row ? (row.sourceReference ?? "") : ""}`
      .toLowerCase()
      .includes(query.toLowerCase()),
  );
  return (
    <section
      className="admin-catalog admin-benefits"
      aria-label="Bons d’achat et promotions"
    >
      <div className="admin-catalog-tabs">
        <button
          type="button"
          aria-pressed={kind === "vouchers"}
          disabled={locked || dirty}
          onClick={() => {
            setKind("vouchers");
            choose();
            setCreating(false);
          }}
        >
          bons d’achat <small>{report?.vouchers.length ?? 0}</small>
        </button>
        <button
          type="button"
          aria-pressed={kind === "promotions"}
          disabled={locked || dirty}
          onClick={() => {
            setKind("promotions");
            choose();
            setCreating(false);
          }}
        >
          codes promo <small>{report?.promotions.length ?? 0}</small>
        </button>
        <button
          className="text-link"
          type="button"
          disabled={locked || dirty}
          onClick={load}
        >
          Actualiser
        </button>
      </div>
      {error && (
        <p className="admin-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="admin-catalog-help">
          {notice}
        </p>
      )}
      {issuedCode && (
        <div className="admin-benefit-code">
          <code>{issuedCode}</code>
          <button
            type="button"
            className="text-link"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(issuedCode);
                setNotice("Code copié.");
              } catch {
                setError("Sélectionnez le code pour le copier.");
              }
            }}
          >
            Copier le code
          </button>
          <p>
            Conservez-le avant de quitter cet écran. La liste n’affiche que ses
            quatre derniers caractères.
          </p>
        </div>
      )}
      <div className="admin-catalog-layout">
        <aside className="admin-benefits-sidebar">
          <button
            className="button button-outline"
            type="button"
            disabled={locked || dirty}
            onClick={() => choose()}
          >
            {kind === "vouchers" ? "Créer un bon" : "Créer un code promo"}
          </button>
          <input
            aria-label="Rechercher un avantage"
            placeholder="Rechercher…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="admin-catalog-list">
            {list.map((row) => (
              <button
                type="button"
                key={row.id}
                aria-pressed={selected === row.id}
                disabled={locked || dirty}
                onClick={() => choose(row)}
              >
                <span>{row.label}</span>
                <small>
                  {row.code ??
                    ("sourceReference" in row ? row.sourceReference : "")}
                </small>
                <small>
                  {"balance" in row
                    ? `${money(row.balance)} disponibles · ${row.state !== "active" ? "désactivé" : new Date(row.expiresAt) <= new Date() ? "expiré" : row.balance === 0 ? "épuisé" : "actif"}`
                    : `${row.kind === "percent" ? `${row.value} %` : money(row.value / 100)} · ${row.uses}${row.maxUses ? ` / ${row.maxUses}` : ""} utilisations${!row.enabled ? " · désactivé" : ""}`}
                </small>
              </button>
            ))}
            {report && !list.length && (
              <p className="admin-catalog-help">
                {query ? "Aucun résultat." : "Aucun avantage créé."}
              </p>
            )}
          </div>
        </aside>
        <div className="admin-catalog-editor">
          {creating || (selected && kind === "promotions") ? (
            <form onSubmit={submit}>
              <h3>
                {kind === "vouchers"
                  ? "Nouveau bon d’achat"
                  : creating
                    ? "Nouveau code promo"
                    : "Code promo"}
              </h3>
              <fieldset disabled={locked}>
                <label htmlFor="benefit-label">libellé</label>
                <input
                  id="benefit-label"
                  required
                  maxLength={100}
                  value={draft.label}
                  onChange={(e) => edit("label", e.target.value)}
                />
                {kind === "promotions" && (
                  <>
                    <label htmlFor="benefit-code">code</label>
                    <input
                      id="benefit-code"
                      required
                      readOnly={!!draft.id}
                      maxLength={40}
                      placeholder="PRINTEMPS10"
                      value={draft.code}
                      onChange={(e) =>
                        edit("code", e.target.value.toUpperCase())
                      }
                    />
                    <div className="admin-catalog-two">
                      <div>
                        <label htmlFor="benefit-kind">réduction</label>
                        <span className="admin-benefit-select">
                          <select
                            id="benefit-kind"
                            value={draft.kind}
                            onChange={(e) => edit("kind", e.target.value)}
                          >
                            <option value="percent">Pourcentage</option>
                            <option value="fixed">Montant fixe</option>
                          </select>
                          <ChevronDown size={16} aria-hidden="true" />
                        </span>
                      </div>
                      <div>
                        <label htmlFor="benefit-minimum">
                          panier minimum (€)
                        </label>
                        <input
                          id="benefit-minimum"
                          inputMode="decimal"
                          required
                          value={draft.minimum}
                          onChange={(e) => edit("minimum", e.target.value)}
                        />
                      </div>
                    </div>
                  </>
                )}
                <label htmlFor="benefit-value">
                  {kind === "vouchers"
                    ? "montant du bon (€)"
                    : draft.kind === "percent"
                      ? "pourcentage (%)"
                      : "montant de la réduction (€)"}
                </label>
                <input
                  id="benefit-value"
                  required
                  inputMode="decimal"
                  value={draft.value}
                  onChange={(e) => edit("value", e.target.value)}
                />
                <div className="admin-catalog-two">
                  {kind === "promotions" && (
                    <div>
                      <label htmlFor="benefit-start">valable à partir du</label>
                      <input
                        id="benefit-start"
                        required
                        type="datetime-local"
                        value={draft.startsAt}
                        onChange={(e) => edit("startsAt", e.target.value)}
                      />
                    </div>
                  )}
                  <div>
                    <label htmlFor="benefit-end">valable jusqu’au</label>
                    <input
                      id="benefit-end"
                      required
                      type="datetime-local"
                      value={draft.expiresAt}
                      onChange={(e) => edit("expiresAt", e.target.value)}
                    />
                  </div>
                </div>
                {kind === "promotions" ? (
                  <>
                    <label htmlFor="benefit-limit">
                      nombre d’utilisations maximum <small>facultatif</small>
                    </label>
                    <input
                      id="benefit-limit"
                      inputMode="numeric"
                      placeholder="Sans limite"
                      value={draft.maxUses}
                      onChange={(e) => edit("maxUses", e.target.value)}
                    />
                    <label className="admin-catalog-toggle">
                      <input
                        type="checkbox"
                        checked={draft.enabled}
                        onChange={(e) => edit("enabled", e.target.checked)}
                      />
                      code actif
                    </label>
                    <p className="admin-catalog-help">
                      Un seul code par commande. Une annulation ne rétablit pas
                      une utilisation.
                    </p>
                  </>
                ) : (
                  <p className="admin-catalog-help">
                    Le solde restant est réutilisable jusqu’à expiration. Aucun
                    e-mail n’est envoyé à la création.
                  </p>
                )}
              </fieldset>
              <div className="admin-catalog-actions">
                <button
                  type="submit"
                  className="button button-outline"
                  disabled={busy}
                >
                  {uncertain
                    ? "Vérifier l’enregistrement"
                    : busy
                      ? "Enregistrement…"
                      : creating
                        ? "Créer"
                        : "Enregistrer"}
                </button>
                <button
                  type="button"
                  className="text-link"
                  disabled={locked}
                  onClick={() => {
                    choose();
                    setCreating(false);
                  }}
                >
                  Annuler
                </button>
              </div>
            </form>
          ) : voucher ? (
            <>
              <h3>{voucher.label}</h3>
              <dl className="admin-benefit-details">
                <div>
                  <dt>solde disponible</dt>
                  <dd>{money(voucher.balance)}</dd>
                </div>
                <div>
                  <dt>montant initial</dt>
                  <dd>{money(voucher.initial)}</dd>
                </div>
                <div>
                  <dt>validité</dt>
                  <dd>jusqu’au {dateLabel(voucher.expiresAt)}</dd>
                </div>
                {voucher.reserved > 0 && (
                  <div>
                    <dt>réservé</dt>
                    <dd>{money(voucher.reserved)}</dd>
                  </div>
                )}
                {voucher.sourceReference && (
                  <div>
                    <dt>produits manquants</dt>
                    <dd>{voucher.sourceReference}</dd>
                  </div>
                )}
              </dl>
              <p className="admin-catalog-help">
                {voucher.code ?? "Code remis au client lors de l’émission."}
              </p>
              <button
                type="button"
                className="text-link"
                disabled={
                  busy ||
                  (!uncertain &&
                    (voucher.reserved > 0 || voucher.state === "expired"))
                }
                onClick={() =>
                  void mutate("voucher-state", {
                    id: voucher.id,
                    expectedState: voucher.state,
                    state: voucher.state === "active" ? "blocked" : "active",
                  })
                }
              >
                {uncertain
                  ? "Vérifier l’enregistrement"
                  : voucher.state === "active"
                    ? "Désactiver ce bon"
                    : "Réactiver ce bon"}
              </button>
            </>
          ) : (
            <p className="admin-catalog-help">
              Sélectionnez un{" "}
              {kind === "vouchers"
                ? "bon pour consulter son solde et son historique"
                : "code promo pour le modifier"}
              , ou créez-en un.
            </p>
          )}
          {selected && (
            <div className="admin-benefit-history">
              <h4>historique</h4>
              {history.length ? (
                history.map((entry, i) => (
                  <div key={i}>
                    <span>
                      {entry.kind
                        ? (movementNames[entry.kind] ?? entry.kind)
                        : "Réduction appliquée"}
                      <small>
                        {entry.reference ?? "Émission boutique"} ·{" "}
                        {dateLabel(entry.createdAt)}
                      </small>
                    </span>
                    <strong>
                      {money(
                        (entry.amountCents ?? entry.discountCents ?? 0) / 100,
                      )}
                    </strong>
                  </div>
                ))
              ) : (
                <p className="admin-catalog-help">
                  Aucune utilisation enregistrée.
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
