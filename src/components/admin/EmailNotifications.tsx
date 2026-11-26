import { useAdminWindowRefresh } from "./AdminWorkspace";
import { AdminSectionHeader, AdminSearch, AdminNotice } from "./AdminWorkspace";
import { useEffect, useRef, useState } from "react";
interface Delivery {
  id: string;
  reference: string;
  event: string;
  state: string;
  attempts: number;
  recipient: string | null;
  createdAt: string;
}
interface Report {
  mode: string;
  counts: Record<string, number>;
  items: Delivery[];
}
const events: Record<string, string> = {
  accepted_customer: "Confirmation client",
  accepted_shop: "Notification boutique",
  ready: "Commande prête",
  cancelled: "Commande annulée",
  shortage_choice: "Produit manquant : choix client",
  shortage_voucher: "Bon d’achat émis",
  shortage_refund: "Traitement du remboursement",
};
const states: Record<string, string> = {
  queued: "En attente",
  processing: "En cours",
  submitted: "Transmis à Brevo",
  failed: "Échec confirmé",
  unknown: "À vérifier dans Brevo",
  skipped: "Démo non envoyée",
};
export function EmailNotifications({
  onSessionExpired,
}: {
  onSessionExpired: () => void;
}) {
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const active = useRef(false);
  const controller = useRef<AbortController | null>(null);
  async function request(path = "", method = "GET") {
    controller.current = new AbortController();
    const response = await fetch(`/api/admin/emails${path}`, {
      method,
      signal: AbortSignal.any([
        controller.current.signal,
        AbortSignal.timeout(10_000),
      ]),
    });
    if (response.status === 401 || response.status === 403) {
      onSessionExpired();
      throw new Error("Votre session a expiré.");
    }
    if (!response.ok)
      throw new Error(
        "Impossible de vérifier les envois. Actualisez avant de réessayer.",
      );
    return response.json();
  }
  async function load() {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      setReport(await request());
    } catch {
      setError(
        "Impossible de charger les notifications. Réessayez en actualisant.",
      );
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
      controller.current?.abort();
    };
  }, []);
  useAdminWindowRefresh(() => {
    void load();
  });
  async function retry(id: string) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await request(`/${id}/retry`, "POST");
      setReport(await request());
      setNotice("La notification a été remise en attente.");
    } catch {
      setError(
        "La relance n’a pas pu être confirmée. Actualisez pour vérifier son état.",
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  const shown =
    report?.items.filter(
      (item) =>
        (filter === "all" ||
          (filter === "pending" &&
            ["queued", "processing"].includes(item.state)) ||
          (filter === "review" && ["failed", "unknown"].includes(item.state)) ||
          (filter === "sent" && item.state === "submitted")) &&
        `${item.reference} ${item.recipient ?? ""} ${events[item.event] ?? item.event}`
          .toLocaleLowerCase("fr-FR")
          .includes(query.trim().toLocaleLowerCase("fr-FR")),
    ) ?? [];
  return (
    <section
      className="admin-emails"
      aria-labelledby="admin-emails-heading"
      aria-busy={busy}
    >
      <AdminSectionHeader
        title="vos notifications"
        id="admin-emails-heading"
        help="« Transmis à Brevo » ne confirme pas la remise dans la boîte mail. Un envoi incertain nécessite une vérification dans les journaux Brevo avant toute relance. Les 100 dernières notifications sont affichées."
      />
      {!report && busy && <p role="status">Chargement des notifications…</p>}
      {report && (
        <>
          {report.mode !== "live" && (
            <p className="admin-workspace-mode">
              {report.mode === "disabled"
                ? "Envois désactivés. Les notifications restent enregistrées."
                : report.mode === "sandbox"
                  ? "Mode test : tous les envois sont redirigés vers l’adresse de test."
                  : "Suivi des notifications de commande."}
            </p>
          )}
          <div
            className="admin-workspace-filters"
            role="group"
            aria-label="Filtrer les notifications"
          >
            {[
              ["all", "toutes"],
              ["pending", "en attente"],
              ["sent", "transmises"],
              ["review", "à vérifier"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <AdminSearch
            label="Rechercher une notification"
            placeholder="Référence, destinataire ou notification"
            value={query}
            onChange={setQuery}
          />
          <div className="admin-email-counts">
            <p>
              <strong>
                {(report.counts.queued ?? 0) + (report.counts.processing ?? 0)}
              </strong>
              en attente
            </p>
            <p>
              <strong>{report.counts.submitted ?? 0}</strong>transmis à Brevo
            </p>
            <p>
              <strong>
                {(report.counts.failed ?? 0) + (report.counts.unknown ?? 0)}
              </strong>
              à vérifier
            </p>
          </div>
          {shown.length ? (
            <ul className="admin-email-list">
              {shown.map((item) => (
                <li key={item.id} data-email-state={item.state}>
                  <div>
                    <h3>{events[item.event] ?? item.event}</h3>
                    <p>
                      {item.reference} · {item.recipient ?? "boutique"}
                    </p>
                    <small>
                      {new Date(item.createdAt).toLocaleString("fr-FR", {
                        timeZone: "Europe/Paris",
                        dateStyle: "short",
                        timeStyle: "short",
                      })}{" "}
                      · {item.attempts} tentative{item.attempts > 1 ? "s" : ""}
                    </small>
                  </div>
                  <div className="admin-email-result">
                    <span>{states[item.state] ?? item.state}</span>
                    {item.state === "failed" && (
                      <button
                        type="button"
                        className="text-link"
                        disabled={busy || report.mode === "disabled"}
                        onClick={() => void retry(item.id)}
                      >
                        Réessayer l’envoi
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="admin-workspace-empty">
              {report.items.length
                ? "Aucune notification ne correspond à votre recherche."
                : "Aucune notification pour le moment."}
            </p>
          )}
        </>
      )}
      <AdminNotice
        title={notice}
        label="Notifications"
        onDismiss={() => setNotice("")}
      />
      {error && (
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => void load()}
        >
          Réessayer
        </button>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
