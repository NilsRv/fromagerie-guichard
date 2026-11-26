import { useAdminWindowRefresh } from "./AdminWorkspace";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { StoredOrder, OrderStatus } from "../../../shared/domain/types";
import { orderStatuses } from "../../../shared/domain/types";
import { formatPickupDate, slotHours } from "../../../shared/domain/pickup";
import { customizationSummary } from "../../../shared/domain/customization";
import { formatPrice } from "../../../shared/catalog";
import { ShortageManager } from "./ShortageManager";
import { AdminSearch, AdminSectionHeader } from "./AdminWorkspace";

const filters = ["toutes", "à préparer", "prêtes", "terminées"] as const;
export function OrdersWorkspace({
  orders,
  busy,
  updating,
  account,
  onRefresh,
  onUpdate,
  onSessionExpired,
}: {
  orders: StoredOrder[];
  busy: boolean;
  updating: string | null;
  account: boolean;
  onRefresh: () => void;
  onUpdate: (id: string, status: OrderStatus) => void;
  onSessionExpired: () => void;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<(typeof filters)[number]>("toutes");
  const [day, setDay] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);
  useAdminWindowRefresh(() => {
    if (!busy && updating === null) onRefresh();
  }, true);
  const matches = (order: StoredOrder, value: typeof filter) =>
    value === "toutes" ||
    (value === "à préparer" &&
      ["À confirmer", "Confirmée"].includes(order.status)) ||
    (value === "prêtes" && order.status === "Prête") ||
    (value === "terminées" && ["Retirée", "Annulée"].includes(order.status));
  const shown = orders
    .filter(
      (order) =>
        matches(order, filter) &&
        (!day || order.date === day) &&
        `${order.reference} ${order.name} ${order.email ?? ""} ${order.phone}`
          .toLocaleLowerCase("fr-FR")
          .includes(query.trim().toLocaleLowerCase("fr-FR")),
    )
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        Number(a.slot !== "Matin") - Number(b.slot !== "Matin") ||
        a.createdAt.localeCompare(b.createdAt),
    );
  return (
    <section
      className="admin-orders-workspace"
      aria-labelledby="admin-orders-title"
      aria-busy={busy}
    >
      <AdminSectionHeader
        title="commandes"
        id="admin-orders-title"
        help="Les commandes payées sont acceptées automatiquement. Consultez une commande pour retrouver les coordonnées, les précisions et gérer les produits manquants."
      >
        <span className="admin-result-count">
          {orders.length} commande{orders.length > 1 ? "s" : ""}
        </span>
      </AdminSectionHeader>
      <div
        className="admin-workspace-filters"
        role="group"
        aria-label="Filtrer les commandes"
      >
        {filters.map((value) => (
          <button
            type="button"
            key={value}
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {value}
            <small>
              {orders.filter((order) => matches(order, value)).length}
            </small>
          </button>
        ))}
      </div>
      <div className="admin-order-search">
        <AdminSearch
          label="Rechercher une commande"
          placeholder="Nom, référence, e-mail ou téléphone"
          value={query}
          onChange={setQuery}
        />
        <div className="admin-date-filter">
          <span>jour de retrait</span>
          <input
            type="date"
            aria-label="Filtrer par jour de retrait"
            value={day}
            onChange={(event) => setDay(event.target.value)}
          />
        </div>
        {day && (
          <button
            type="button"
            className="text-link"
            onClick={() => setDay("")}
          >
            Tous les jours
          </button>
        )}
      </div>
      {!shown.length ? (
        <p className="admin-workspace-empty">
          {orders.length
            ? "Aucune commande ne correspond à votre recherche."
            : "Aucune commande pour le moment."}
        </p>
      ) : (
        <div className="admin-orders">
          {shown.map((order) => (
            <article className="admin-order" key={order.requestId}>
              <div className="admin-order-overview">
                <div className="admin-order-customer">
                  <span className="admin-order-reference">
                    {order.reference}
                  </span>
                  <h3>{order.name}</h3>
                </div>
                <div className="admin-order-pickup">
                  <span>{formatPickupDate(order.date)}</span>
                  <small>
                    {order.slot.toLocaleLowerCase("fr-FR")} ·{" "}
                    {slotHours(order.date, order.slot).replace(" – ", " - ")} ·{" "}
                    {order.items.reduce((sum, item) => sum + item.quantity, 0)}{" "}
                    article
                    {order.items.reduce((sum, item) => sum + item.quantity, 0) >
                    1
                      ? "s"
                      : ""}
                  </small>
                </div>
                <div className="admin-order-status">
                  <select
                    aria-label={`Statut ${order.reference}`}
                    value={order.status}
                    disabled={busy || updating !== null}
                    onChange={(event) => {
                      const status = orderStatuses.find(
                        (value) => value === event.target.value,
                      );
                      if (status) onUpdate(order.requestId, status);
                    }}
                  >
                    {orderStatuses.map((status) => (
                      <option key={status}>{status}</option>
                    ))}
                  </select>
                  {order.payment && (
                    <span>{formatPrice(order.payment.amount)}</span>
                  )}
                </div>
                <button
                  type="button"
                  className="admin-order-expand"
                  aria-label={`Consulter ${order.reference}`}
                  aria-expanded={expanded === order.requestId}
                  aria-controls={`order-${order.requestId}`}
                  onClick={() =>
                    setExpanded(
                      expanded === order.requestId ? null : order.requestId,
                    )
                  }
                >
                  <ChevronDown size={18} aria-hidden="true" />
                </button>
              </div>
              {expanded === order.requestId && (
                <div
                  className="admin-order-content"
                  id={`order-${order.requestId}`}
                >
                  <div className="admin-order-contact">
                    <a href={`tel:${order.phone.replace(/[^\d+]/g, "")}`}>
                      {order.phone}
                    </a>
                    {order.email && (
                      <a href={`mailto:${order.email}`}>{order.email}</a>
                    )}
                  </div>
                  <ul className="admin-order-items">
                    {order.items.map((item, index) => (
                      <li key={index}>
                        <div>
                          <strong>
                            {item.quantity} × {item.name}
                          </strong>
                          <span>{item.option}</span>
                          {item.customization && (
                            <p>{customizationSummary(item.customization)}</p>
                          )}
                        </div>
                        {item.unitPrice !== undefined && (
                          <span>
                            {formatPrice(item.unitPrice * item.quantity)}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                  {order.note && (
                    <div className="admin-order-note">
                      <span>pour le retrait</span>
                      <p>{order.note}</p>
                    </div>
                  )}
                  <details className="admin-order-information">
                    <summary>paiement et facturation</summary>
                    {order.payment && (
                      <p>
                        {order.payment.method === "none"
                          ? "Sans paiement"
                          : "Carte"}{" "}
                        · {order.payment.status} ·{" "}
                        {formatPrice(order.payment.amount)}
                      </p>
                    )}
                    {order.billingAddress && (
                      <p>
                        {order.billingAddress.name},{" "}
                        {order.billingAddress.address}
                        {order.billingAddress.line2 &&
                          `, ${order.billingAddress.line2}`}
                        , {order.billingAddress.postalCode}{" "}
                        {order.billingAddress.city},{" "}
                        {order.billingAddress.country}
                      </p>
                    )}
                  </details>
                  {account && (
                    <ShortageManager
                      order={order}
                      onSessionExpired={onSessionExpired}
                    />
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
