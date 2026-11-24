import { isStoredOrders, responseMessage } from "../api/contracts";
import type { FormEvent } from "react";
import type { StoredOrder, OrderStatus } from "../../shared/domain/types";
import { orderStatuses } from "../../shared/domain/types";
import { BenefitsManager } from "../components/admin/BenefitsManager";
import { customizationSummary } from "../../shared/domain/customization";
import "../styles/admin.css";
import { useEffect, useState } from "react";
import {
  AdminAccess,
  authRequest,
  getShopSession,
} from "../components/admin/AdminAccess";
import { CatalogManager } from "../components/admin/CatalogManager";
import { ShortageManager } from "../components/admin/ShortageManager";
import { EmailNotifications } from "../components/admin/EmailNotifications";
import { PickupClosures } from "../components/admin/PickupClosures";
export default function Admin() {
  const [view, setView] = useState("orders");
  const [benefitsEditing, setBenefitsEditing] = useState(false);
  const [catalogEditing, setCatalogEditing] = useState(false);
  const [mode, setMode] = useState<"account" | "demo-key" | null>(null);
  useEffect(() => {
    getShopSession()
      .then((result) => setMode(result.mode))
      .catch(() =>
        setError("L’espace boutique est momentanément indisponible."),
      );
  }, []);
  const [token, setToken] = useState("");
  const [orders, setOrders] = useState<StoredOrder[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(e?: FormEvent<HTMLFormElement>) {
    e?.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/orders", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data: unknown = await res.json();
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) setOrders(null);
        throw new Error(
          responseMessage(data, "Impossible de charger les commandes."),
        );
      }
      if (!isStoredOrders(data))
        throw new Error("La liste des commandes n’a pas pu être vérifiée.");
      setOrders(data);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function update(id: string, status: OrderStatus) {
    setError("");
    try {
      const res = await fetch(`/api/admin/orders/${id}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) setOrders(null);
        throw new Error(
          responseMessage(
            await res.json(),
            "Impossible de modifier la commande.",
          ),
        );
      }
      setOrders(
        (current) =>
          current?.map((o) => (o.requestId === id ? { ...o, status } : o)) ??
          null,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    }
  }
  return (
    <section className="admin-page page-pad">
      <span className="eyebrow">ESPACE BOUTIQUE · ACCÈS PRIVÉ</span>
      <h1>
        Les demandes
        <br />
        de <em>retrait</em>
      </h1>
      {mode === null ? (
        <p role="status">Chargement de l’espace boutique…</p>
      ) : orders === null && mode === "account" ? (
        <AdminAccess onAuthenticated={() => load()} />
      ) : orders === null ? (
        <form className="admin-login" onSubmit={load}>
          <label htmlFor="admin-key">Clé de gestion</label>
          <input
            id="admin-key"
            type="password"
            required
            autoComplete="off"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <button className="button" disabled={busy}>
            {busy ? "Connexion…" : "Ouvrir les demandes"}
          </button>
        </form>
      ) : (
        <>
          <div className="admin-toolbar">
            <p>
              {orders.length} demande{orders.length > 1 ? "s" : ""} ·{" "}
              {mode === "demo-key"
                ? "Confirmez le tarif et le créneau par téléphone avant de changer le statut."
                : "Commandes acceptées, à préparer pour le créneau choisi."}
            </p>
            {(mode !== "account" || view === "orders") && (
              <button
                className="text-link"
                onClick={() => load()}
                disabled={busy}
              >
                Actualiser
              </button>
            )}
            <button
              className="text-link"
              onClick={async () => {
                try {
                  if (mode === "account") await authRequest("sign-out");
                  setOrders(null);
                  setToken("");
                } catch {
                  setError("Impossible de fermer la session. Réessayez.");
                }
              }}
            >
              Déconnexion
            </button>
          </div>
          {mode === "account" && (
            <nav className="admin-sections" aria-label="Gestion boutique">
              <button
                type="button"
                disabled={
                  (view === "catalog" && catalogEditing) ||
                  (view === "benefits" && benefitsEditing)
                }
                aria-pressed={view === "orders"}
                onClick={() => setView("orders")}
              >
                commandes
              </button>
              <button
                type="button"
                disabled={
                  (view === "catalog" && catalogEditing) ||
                  (view === "benefits" && benefitsEditing)
                }
                aria-pressed={view === "slots"}
                onClick={() => setView("slots")}
              >
                créneaux
              </button>
              <button
                type="button"
                disabled={view === "benefits" && benefitsEditing}
                aria-pressed={view === "catalog"}
                onClick={() => setView("catalog")}
              >
                catalogue
              </button>
              <button
                type="button"
                disabled={
                  (view === "catalog" && catalogEditing) ||
                  (view === "benefits" && benefitsEditing)
                }
                aria-pressed={view === "emails"}
                onClick={() => setView("emails")}
              >
                notifications
              </button>
              <button
                type="button"
                disabled={view === "catalog" && catalogEditing}
                aria-pressed={view === "benefits"}
                onClick={() => setView("benefits")}
              >
                bons et promos
              </button>
            </nav>
          )}
          {mode === "account" && view === "slots" ? (
            <PickupClosures
              orders={orders}
              onRefreshOrders={() => load()}
              onSessionExpired={() => setOrders(null)}
            />
          ) : mode === "account" && view === "catalog" ? (
            <CatalogManager
              onSessionExpired={() => setOrders(null)}
              onEditingChange={setCatalogEditing}
            />
          ) : mode === "account" && view === "benefits" ? (
            <BenefitsManager
              onSessionExpired={() => setOrders(null)}
              onEditingChange={setBenefitsEditing}
            />
          ) : mode === "account" && view === "emails" ? (
            <EmailNotifications onSessionExpired={() => setOrders(null)} />
          ) : orders.length === 0 ? (
            <p className="admin-empty">Aucune demande pour le moment.</p>
          ) : (
            <div className="admin-orders">
              {orders.map((o) => (
                <article key={o.requestId} className="admin-order">
                  <div className="admin-order-top">
                    <span className="eyebrow">{o.reference}</span>
                    <select
                      aria-label={`Statut ${o.reference}`}
                      value={o.status}
                      onChange={(e) => {
                        const status = orderStatuses.find(
                          (status) => status === e.target.value,
                        );
                        if (status) void update(o.requestId, status);
                      }}
                    >
                      {orderStatuses.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <h2>{o.name}</h2>
                  <a href={`tel:${o.phone.replace(/[^\d+]/g, "")}`}>
                    {o.phone}
                  </a>
                  {o.email && (
                    <a href={`mailto:${o.email}`} className="admin-email">
                      {o.email}
                    </a>
                  )}
                  <p className="admin-date">
                    {o.date} · {o.slot}
                  </p>
                  {o.payment && (
                    <p className="admin-note">
                      {o.payment.method === "none" ? "Sans paiement" : "Carte"}{" "}
                      · {o.payment.status} ·{" "}
                      {o.payment.amount.toLocaleString("fr-FR", {
                        style: "currency",
                        currency: "EUR",
                      })}
                    </p>
                  )}
                  {o.billingAddress && (
                    <p className="admin-note">
                      Facturation : {o.billingAddress.name},{" "}
                      {o.billingAddress.address}
                      {o.billingAddress.line2 &&
                        `, ${o.billingAddress.line2}`},{" "}
                      {o.billingAddress.postalCode} {o.billingAddress.city},{" "}
                      {o.billingAddress.country}
                    </p>
                  )}
                  <ul>
                    {o.items.map((x, i) => (
                      <li key={i}>
                        {x.quantity} × {x.name} · {x.option}
                        {x.customization && (
                          <p className="admin-note">
                            {customizationSummary(x.customization)}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                  {o.note && <p className="admin-note">{o.note}</p>}
                  {mode === "account" && (
                    <ShortageManager
                      order={o}
                      onSessionExpired={() => setOrders(null)}
                    />
                  )}
                </article>
              ))}
            </div>
          )}
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
