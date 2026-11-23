import { useEffect, useMemo, useRef, useState } from "react";
import { PickupDaySelector } from "../PickupDaySelector";
import {
  dateOffset,
  formatPickupDate,
  parisTime,
  PICKUP_MAX_DAYS,
  slotHours,
  workPeriods,
} from "../../../shared/domain/pickup";
import type { PickupClosure, StoredOrder } from "../../../shared/domain/types";

export function PickupClosures({
  orders,
  onSessionExpired,
  onRefreshOrders,
}: {
  orders: StoredOrder[];
  onSessionExpired: () => void;
  onRefreshOrders: () => Promise<boolean>;
}) {
  const [now, setNow] = useState(() => new Date());
  const days = useMemo(
    () =>
      Array.from({ length: PICKUP_MAX_DAYS + 1 }, (_, index) => {
        const date = dateOffset(index, now);
        return { date, slots: workPeriods(date).map((period) => period.slot) };
      }).filter((day) => day.slots.length),
    [now],
  );
  const [selected, setSelected] = useState(() => days[0]?.date ?? "");
  const date = days.some((day) => day.date === selected)
    ? selected
    : (days[0]?.date ?? "");
  const [closures, setClosures] = useState<PickupClosure[] | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const activeRequest = useRef(false);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);
  async function request(method = "GET", body?: object) {
    controller.current = new AbortController();
    const response = await fetch("/api/admin/pickup/closures", {
      method,
      headers: { "Content-Type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.any([
        controller.current.signal,
        AbortSignal.timeout(10_000),
      ]),
    });
    if (response.status === 401 || response.status === 403) {
      onSessionExpired();
      throw new Error("Votre session a expiré. Reconnectez-vous.");
    }
    if (!response.ok)
      throw new Error(
        "Impossible de confirmer la modification. Actualisez les créneaux avant de réessayer.",
      );
    return response.json();
  }
  async function load(refreshOrders = false) {
    if (activeRequest.current) return;
    activeRequest.current = true;
    setBusy(true);
    setError("");
    try {
      const next = await request();
      if (refreshOrders && !(await onRefreshOrders()))
        throw new Error("Commandes indisponibles.");
      setClosures(next);
      setStale(false);
      setNow(new Date());
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setStale(true);
        setError(
          "Impossible de charger les créneaux. Réessayez en actualisant.",
        );
      }
    } finally {
      activeRequest.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    const refresh = () => {
      void load(true);
    };
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, []);
  async function change(period: PickupClosure["period"], closed: boolean) {
    if (activeRequest.current || stale || closures === null) return;
    activeRequest.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const value: PickupClosure = {
        date,
        period,
        reason: closed ? reason.trim() : "",
      };
      await request("PUT", { ...value, closed });
      setClosures((current) => [
        ...(current ?? []).filter(
          (item) => item.date !== date || item.period !== period,
        ),
        ...(closed ? [value] : []),
      ]);
      setReason("");
      setNotice(
        `${period === "morning" ? "Matinée" : "Après-midi"} du ${formatPickupDate(date)} ${closed ? (period === "morning" ? "fermée aux nouveaux retraits" : "fermé aux nouveaux retraits") : period === "morning" ? "rouverte aux retraits" : "rouvert aux retraits"}.`,
      );
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setStale(true);
        setError(
          error instanceof Error && error.message.startsWith("Impossible")
            ? error.message
            : "La modification n’a pas pu être confirmée. Actualisez les créneaux avant de réessayer.",
        );
      }
    } finally {
      activeRequest.current = false;
      setBusy(false);
    }
  }
  const local = parisTime(now);
  return (
    <section
      className="admin-pickup"
      aria-labelledby="admin-pickup-heading"
      aria-busy={busy}
    >
      <div className="admin-pickup-heading">
        <div>
          <h2 id="admin-pickup-heading">vos créneaux de retrait</h2>
          <p>
            Fermez une demi-journée aux nouvelles commandes. Les commandes déjà
            enregistrées sont conservées.
          </p>
        </div>
        <button
          type="button"
          className="text-link"
          disabled={busy}
          onClick={() => {
            setNotice("");
            void load(true);
          }}
        >
          Actualiser les créneaux
        </button>
      </div>
      <div className="admin-pickup-layout">
        <div className="admin-pickup-calendar">
          <PickupDaySelector
            value={date}
            days={days}
            disabled={busy}
            invalid={false}
            onChange={(value: string) => {
              setSelected(value);
              setReason("");
              setNotice("");
            }}
          />
          <p className="admin-pickup-window">
            Les trois prochaines semaines · heure de Paris
          </p>
        </div>
        <div className="admin-pickup-day">
          <h3>{formatPickupDate(date)}</h3>
          {closures === null ? (
            <p role="status">
              {busy
                ? "Chargement des créneaux…"
                : "Les créneaux sont momentanément indisponibles."}
            </p>
          ) : (
            <>
              <div className="admin-pickup-periods">
                {workPeriods(date).map((period) => {
                  const key = period.slot === "Matin" ? "morning" : "afternoon";
                  const closure = closures.find(
                    (item) => item.date === date && item.period === key,
                  );
                  const count = orders.filter(
                    (order) =>
                      order.date === date &&
                      order.slot === period.slot &&
                      order.status !== "Annulée",
                  ).length;
                  const elapsed =
                    date === local.date && period.end <= local.minutes;
                  return (
                    <article
                      className="admin-pickup-period"
                      data-period={key}
                      data-closed={Boolean(closure)}
                      key={key}
                    >
                      <div className="admin-pickup-period-title">
                        <h4>{period.slot.toLowerCase()}</h4>
                        <span className="admin-pickup-state">
                          {elapsed
                            ? "terminé"
                            : closure
                              ? "fermé au retrait"
                              : "ouvert au retrait"}
                        </span>
                      </div>
                      <p className="admin-pickup-hours">
                        {slotHours(date, period.slot)}
                      </p>
                      <p className="admin-pickup-count">
                        {count
                          ? `${count} commande${count > 1 ? "s" : ""} enregistrée${count > 1 ? "s" : ""}`
                          : "Aucune commande enregistrée"}
                      </p>
                      {closure?.reason && (
                        <p className="admin-pickup-reason">{closure.reason}</p>
                      )}
                      <button
                        className="admin-pickup-action"
                        type="button"
                        disabled={busy || stale || elapsed}
                        onClick={() => void change(key, !closure)}
                        aria-label={`${closure ? "Rouvrir" : "Fermer"} le créneau du ${formatPickupDate(date)} ${period.slot.toLowerCase()}`}
                      >
                        {closure ? "Rouvrir ce créneau" : "Fermer ce créneau"}
                      </button>
                    </article>
                  );
                })}
              </div>
              <div className="admin-pickup-note">
                <span id="closure-reason-label">
                  motif interne <small>facultatif</small>
                </span>
                <input
                  aria-labelledby="closure-reason-label"
                  aria-describedby="closure-reason-help"
                  value={reason}
                  maxLength={500}
                  disabled={busy || stale}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Une précision pour la boutique…"
                />
                <p id="closure-reason-help">
                  Associé au prochain créneau fermé, sans être affiché aux
                  clients.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      {notice && (
        <p className="admin-pickup-notice" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
