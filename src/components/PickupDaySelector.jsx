import { useEffect, useId, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { parisTime } from "../../shared/domain/pickup";

const asDate = (value) => new Date(`${value}T12:00:00Z`);
const iso = (value) => value.toISOString().slice(0, 10);
function weekStart(value) {
  const date = asDate(value);
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return iso(date);
}
function shift(value, days) {
  const date = asDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return iso(date);
}
function rangeLabel(start) {
  const end = shift(start, 6);
  const format = (value) =>
    asDate(value).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    });
  return start.slice(0, 7) === end.slice(0, 7)
    ? `${Number(start.slice(-2))} - ${format(end)}`
    : `${format(start)} - ${format(end)}`;
}

export function PickupDaySelector({
  value,
  days,
  disabled,
  invalid,
  onChange,
}) {
  const id = useId();
  const root = useRef(null);
  const pendingFocus = useRef(null);
  const today = parisTime().date;
  const available = days.map((day) => day.date);
  const enabled = new Set(available);
  const weeks = [...new Set(available.map(weekStart))];
  const [week, setWeek] = useState(() =>
    weekStart(value || available[0] || today),
  );
  const [active, setActive] = useState(value || available[0]);
  const shownWeek = weeks.includes(week) ? week : weeks[0];
  const index = weeks.indexOf(shownWeek);
  const dates = shownWeek
    ? Array.from({ length: 7 }, (_, offset) => shift(shownWeek, offset))
    : [];
  const tabDay =
    dates.includes(active) && enabled.has(active)
      ? active
      : dates.find((date) => enabled.has(date));
  useEffect(() => {
    if (value) {
      setWeek(weekStart(value));
      setActive(value);
    }
  }, [value]);
  useEffect(() => {
    if (pendingFocus.current) {
      root.current
        ?.querySelector(`[data-date="${pendingFocus.current}"]`)
        ?.focus({ preventScroll: true });
      pendingFocus.current = null;
    }
  }, [week, active]);
  function moveWeek(delta) {
    const next = weeks[index + delta];
    if (!next) return;
    setWeek(next);
    setActive(available.find((date) => weekStart(date) === next));
  }
  function keyboard(event) {
    if (!event.target.matches("[data-pickup-day]")) return;
    const offsets = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
      PageUp: -7,
      PageDown: 7,
    };
    let offset = offsets[event.key];
    const current = event.target.dataset.date;
    if (event.key === "Home") offset = -((asDate(current).getUTCDay() + 6) % 7);
    if (event.key === "End")
      offset = 6 - ((asDate(current).getUTCDay() + 6) % 7);
    if (offset === undefined) return;
    event.preventDefault();
    const target = shift(current, offset);
    const next =
      offset < 0
        ? available.findLast((date) => date <= target)
        : available.find((date) => date >= target);
    if (!next) return;
    pendingFocus.current = next;
    setWeek(weekStart(next));
    setActive(next);
  }
  return (
    <div
      id="pickup-date"
      className="pickup-days"
      ref={root}
      role="group"
      aria-labelledby={`${id}-label`}
      aria-invalid={invalid || undefined}
      aria-describedby={invalid ? "pickup-date-error" : undefined}
      data-value={value}
      onKeyDown={keyboard}
    >
      <div className="pickup-days-heading">
        <span id={`${id}-label`} aria-live="polite">
          {shownWeek ? rangeLabel(shownWeek) : "Aucun jour disponible"}
        </span>
        <div className="pickup-week-navigation">
          <button
            type="button"
            aria-label="Semaine précédente"
            disabled={disabled || index <= 0}
            onClick={() => moveWeek(-1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Semaine suivante"
            disabled={disabled || index >= weeks.length - 1}
            onClick={() => moveWeek(1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="pickup-days-row">
        {dates.map((date) => {
          const day = asDate(date);
          return (
            <button
              key={date}
              type="button"
              data-pickup-day
              data-date={date}
              aria-label={day.toLocaleDateString("fr-FR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                timeZone: "UTC",
              })}
              aria-pressed={date === value}
              aria-current={date === today ? "date" : undefined}
              disabled={disabled || !enabled.has(date)}
              tabIndex={date === tabDay ? 0 : -1}
              onClick={() => {
                setActive(date);
                onChange(date);
              }}
            >
              <span>
                {day
                  .toLocaleDateString("fr-FR", {
                    weekday: "short",
                    timeZone: "UTC",
                  })
                  .replace(".", "")}
              </span>
              <strong>{day.getUTCDate()}</strong>
              <small>
                {day
                  .toLocaleDateString("fr-FR", {
                    month: "short",
                    timeZone: "UTC",
                  })
                  .replace(".", "")}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
