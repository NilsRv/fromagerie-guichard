import { OrdersWorkspace } from "../components/admin/OrdersWorkspace";
import { AdminNotice } from "../components/admin/AdminWorkspace";
import {
  useAdminNavigation,
  type AdminView,
} from "../components/admin/AdminNavigation";
import { isStoredOrders, responseMessage } from "../api/contracts";
import type { FormEvent } from "react";
import type { StoredOrder, OrderStatus } from "../../shared/domain/types";
import { BenefitsManager } from "../components/admin/BenefitsManager";
import "../styles/admin.css";
import "../styles/admin-workspace.css";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AdminAccess,
  authRequest,
  getShopSession,
} from "../components/admin/AdminAccess";
import { CatalogManager } from "../components/admin/CatalogManager";
import { EmailNotifications } from "../components/admin/EmailNotifications";
import { PickupClosures } from "../components/admin/PickupClosures";
export default function Admin() {
  const [view, setView] = useState<AdminView>("orders");
  const { setNavigation } = useAdminNavigation();
  const [email, setEmail] = useState("");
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
  const [updating, setUpdating] = useState<string | null>(null);
  const updatingRef = useRef(false);
  const [notice, setNotice] = useState("");
  const signOut = useCallback(async () => {
    try {
      if (mode === "account") await authRequest("sign-out");
      setOrders(null);
      setToken("");
    } catch {
      setError("Impossible de fermer la session. Réessayez.");
    }
  }, [mode]);
  useEffect(() => {
    setNavigation(
      orders !== null && mode === "account"
        ? {
            email,
            signOut,
            view,
            locked:
              (view === "catalog" && catalogEditing) ||
              (view === "benefits" && benefitsEditing),
            selectView: setView,
          }
        : null,
    );
  }, [
    orders,
    mode,
    email,
    view,
    catalogEditing,
    benefitsEditing,
    setNavigation,
    signOut,
  ]);
  useEffect(() => () => setNavigation(null), [setNavigation]);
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
      if (mode === "account") {
        const session = await getShopSession();
        if (!session.authenticated) {
          setOrders(null);
          throw new Error("Votre session a expiré. Reconnectez-vous.");
        }
        setEmail(session.user?.email ?? "");
      }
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
    if (updatingRef.current) return;
    updatingRef.current = true;
    setUpdating(id);
    setNotice("");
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
      setNotice("Statut de la commande enregistré");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Une erreur est survenue.");
    } finally {
      updatingRef.current = false;
      setUpdating(null);
    }
  }
  return (
    <section
      className={`admin-page page-pad${orders !== null ? " admin-workspace" : ""}${orders !== null && view === "catalog" ? " admin-page--catalog" : ""}`}
    >
      {orders === null && (
        <h1>
          Les demandes
          <br />
          de <em>retrait</em>
        </h1>
      )}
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
          {mode === "demo-key" && (
            <div
              className={`admin-toolbar${view === "catalog" ? " admin-toolbar-catalog" : ""}`}
            >
              {view === "orders" && (
                <p>
                  {orders.length} demande{orders.length > 1 ? "s" : ""} ·{" "}
                  {mode === "demo-key"
                    ? "Confirmez le tarif et le créneau par téléphone avant de changer le statut."
                    : "Commandes acceptées, à préparer pour le créneau choisi."}
                </p>
              )}
              {mode === "demo-key" && (
                <button className="text-link" onClick={() => void signOut()}>
                  Déconnexion
                </button>
              )}
            </div>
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
          ) : (
            <OrdersWorkspace
              orders={orders}
              busy={busy}
              updating={updating}
              account={mode === "account"}
              onRefresh={() => void load()}
              onUpdate={(id, status) => void update(id, status)}
              onSessionExpired={() => setOrders(null)}
            />
          )}
        </>
      )}
      <AdminNotice
        title={notice}
        label="Commandes"
        onDismiss={() => setNotice("")}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {error && orders !== null && view === "orders" && (
        <button
          type="button"
          className="text-link"
          disabled={busy || updating !== null}
          onClick={() => void load()}
        >
          Réessayer
        </button>
      )}
    </section>
  );
}
