import { useRef, useState } from "react";
import type { StoredOrder } from "../../../shared/domain/types.ts";
import type { ShortageView } from "../../../shared/domain/shortages.ts";
import { shortageMoney as money } from "../../../shared/domain/shortages.ts";
const states = {
  awaiting_choice: "En attente du choix client",
  resolved: "Traité",
  needs_review: "À vérifier avec le client",
  refund_pending: "Remboursement à traiter",
};
export function ShortageManager({
  order,
  onSessionExpired,
}: {
  order: StoredOrder;
  onSessionExpired: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [cases, setCases] = useState<ShortageView[] | null>(null);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [url, setUrl] = useState("");
  const [copied, setCopied] = useState(false);
  const active = useRef(false);
  const pending = useRef<{
    requestId: string;
    items: { position: number; quantity: number }[];
    reason: string;
  } | null>(null);
  const [uncertain, setUncertain] = useState(false);
  async function request(path = "", body?: unknown) {
    const response = await fetch(
      `/api/admin/orders/${order.requestId}/shortages${path}`,
      {
        method: body ? "POST" : "GET",
        ...(body
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(body),
            }
          : {}),
        signal: AbortSignal.timeout(15_000),
      },
    );
    const result = await response.json();
    if (response.status === 401 || response.status === 403) onSessionExpired();
    if (!response.ok)
      throw Object.assign(
        new Error(result.message || "Impossible de vérifier les manques."),
        { status: response.status },
      );
    return result;
  }
  async function load() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      setCases(await request());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Actualisation impossible.");
      setCases(null);
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (active.current || !cases) return;
    pending.current ??= {
      requestId: crypto.randomUUID(),
      items: Object.entries(quantities)
        .filter(([, n]) => Number(n) > 0)
        .map(([position, n]) => ({
          position: Number(position),
          quantity: Number(n),
        })),
      reason,
    };
    if (!pending.current.items.length || !pending.current.reason.trim()) {
      pending.current = null;
      setError("Sélectionnez au moins une quantité et indiquez un motif.");
      return;
    }
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await request("", pending.current);
      setUrl(result.url ?? "");
      setCopied(false);
      setQuantities({});
      setReason("");
      pending.current = null;
      setUncertain(false);
      setCases(await request());
    } catch (e) {
      const rejected =
        e instanceof Error &&
        "status" in e &&
        [400, 404, 409].includes(Number(e.status));
      if (rejected || !pending.current) {
        pending.current = null;
        setUncertain(false);
        setCases(null);
        setError(
          `${e instanceof Error ? e.message : "Actualisation impossible."} Actualisez les manques avant de continuer.`,
        );
      } else {
        setUncertain(true);
        setError(
          `${e instanceof Error ? e.message : "Réponse interrompue."} Réessayez le même signalement pour vérifier son enregistrement.`,
        );
      }
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  async function renew(id: string) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    setUrl("");
    try {
      const result = await request(`/${id}/renew`, {});
      setUrl(result.url);
      setCopied(false);
      setCases(await request());
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Impossible de renouveler le lien.",
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  return (
    <section className="admin-shortages" aria-busy={busy}>
      <button
        type="button"
        className="text-link"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          if (!open) void load();
        }}
      >
        Produits manquants
      </button>
      {open && (
        <div className="admin-shortages-body">
          <div className="admin-shortages-heading">
            <h3>produits manquants</h3>
            <button
              className="text-link"
              type="button"
              disabled={busy}
              onClick={() => void load()}
            >
              Actualiser les manques
            </button>
          </div>
          {cases && (
            <>
              {cases.length > 0 && (
                <div className="admin-shortage-cases">
                  {cases.map((row) => (
                    <article key={row.id}>
                      <p>
                        <strong>{money(row.amountCents)}</strong> ·{" "}
                        {states[row.state]}
                        {row.simulation && row.choice === "refund"
                          ? " · simulation"
                          : ""}
                      </p>
                      <p>
                        {row.items
                          .map(
                            (item) =>
                              `${item.quantity} × ${item.name} (${item.option})`,
                          )
                          .join(" · ")}
                      </p>
                      <p>{row.reason}</p>
                      {row.choice && (
                        <p>
                          Choix :{" "}
                          {row.choice === "voucher"
                            ? "bon d’achat"
                            : "remboursement"}
                        </p>
                      )}
                      {row.state === "needs_review" && (
                        <p>
                          Bon d’origine expiré ou bloqué : traitement à convenir
                          avec le client. Aucune restitution n’est confirmée.
                        </p>
                      )}
                      {!row.choice && (
                        <button
                          className="text-link"
                          type="button"
                          disabled={busy || uncertain}
                          onClick={() => void renew(row.id)}
                        >
                          Renouveler le lien et l’e-mail
                        </button>
                      )}
                    </article>
                  ))}
                </div>
              )}
              {!["Annulée", "À confirmer"].includes(order.status) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <p className="admin-note">
                    Indiquez uniquement les nouvelles quantités manquantes. Le
                    montant est recalculé après réduction depuis la commande
                    d’origine.
                  </p>
                  <div className="admin-missing-lines">
                    {order.items.map((item, position) => {
                      const reported = cases
                        .flatMap((row) => row.items)
                        .filter((line) => line.position === position)
                        .reduce((sum, line) => sum + line.quantity, 0);
                      const remaining = item.quantity - reported;
                      return (
                        <div key={position}>
                          <span id={`missing-${order.requestId}-${position}`}>
                            {item.name}
                            <small>
                              {item.option}
                              {reported
                                ? ` · ${reported} déjà signalé${reported > 1 ? "s" : ""}`
                                : ""}
                            </small>
                          </span>
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            max={remaining}
                            step="1"
                            value={quantities[position] ?? "0"}
                            disabled={busy || uncertain || remaining <= 0}
                            aria-labelledby={`missing-${order.requestId}-${position}`}
                            onChange={(e) =>
                              setQuantities({
                                ...quantities,
                                [position]: e.target.value,
                              })
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                  <p id={`reason-${order.requestId}`} className="admin-note">
                    motif communiqué au client
                  </p>
                  <textarea
                    aria-labelledby={`reason-${order.requestId}`}
                    rows={2}
                    maxLength={500}
                    value={reason}
                    disabled={busy || uncertain}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Le produit n’est plus disponible…"
                  />
                  <button className="button" disabled={busy}>
                    {busy
                      ? "Enregistrement…"
                      : uncertain
                        ? "Réessayer le signalement"
                        : "Proposer le choix au client"}
                  </button>
                </form>
              )}
            </>
          )}
          {url && (
            <div className="admin-shortage-link">
              <p>
                Le lien personnel est prêt. L’e-mail est enregistré dans les
                notifications
                {order.payment.mode === "simulation" ? " de démonstration" : ""}
                .
              </p>
              <a href={url} target="_blank" rel="noreferrer">
                Ouvrir le choix client
              </a>
              <button
                type="button"
                className="text-link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    setCopied(true);
                  } catch {
                    setError("Utilisez le lien pour ouvrir le choix client.");
                  }
                }}
              >
                {copied ? "Lien copié" : "Copier le lien"}
              </button>
            </div>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
