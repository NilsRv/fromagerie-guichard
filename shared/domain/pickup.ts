// Heures locales de la boutique (Europe/Paris).
export const PICKUP_MAX_DAYS = 21;
const morning = { slot: "Matin", start: 9 * 60, end: 13 * 60 };
const afternoon = { slot: "Après-midi", start: 16 * 60, end: 19 * 60 + 30 };
const week = [
  [{ ...morning, start: 9 * 60 + 30 }],
  [],
  [morning, afternoon],
  [morning, afternoon],
  [morning],
  [morning, afternoon],
  [morning, afternoon],
];
export function weekdayPeriods(day: number) {
  return week[day] || [];
}
export function workPeriods(date: string) {
  return weekdayPeriods(new Date(date + "T12:00:00Z").getUTCDay());
}
export function slotHours(date: string, slot: string) {
  const period = workPeriods(date).find((p) => p.slot === slot);
  const hour = (minutes: number) =>
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return period ? `${hour(period.start)} - ${hour(period.end)}` : "";
}
export function parisTime(now = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Paris",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map(({ type, value }) => [type, value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes:
      Number(parts.hour) * 60 +
      Number(parts.minute) +
      Number(parts.second) / 60,
  };
}
export function dateOffset(days: number, now = new Date()) {
  const date = new Date(parisTime(now).date + "T12:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function openSlots(date: string) {
  return workPeriods(date).map(({ slot }) => slot);
}
export function pickupDays(now = new Date()) {
  const current = parisTime(now);
  let completePeriod = false;
  const days = [];
  for (let offset = 0; offset <= PICKUP_MAX_DAYS; offset++) {
    const day = new Date(current.date + "T12:00:00Z");
    day.setUTCDate(day.getUTCDate() + offset);
    const date = day.toISOString().slice(0, 10);
    const slots = [];
    for (const { slot, start } of workPeriods(date)) {
      // Une demande passée l’après-midi ne mobilise pas cette même
      // demi-journée, y compris pendant la pause entre 13 h et 16 h.
      if (offset === 0 && slot === "Après-midi" && current.minutes >= 13 * 60)
        continue;
      if (offset * 1440 + start < current.minutes) continue;
      if (completePeriod) slots.push(slot);
      // Cette période pourra être travaillée intégralement avant la suivante.
      completePeriod = true;
    }
    if (slots.length) days.push({ date, slots });
  }
  return days;
}
export function pickupError(date: unknown, slot: unknown, now = new Date()) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date))
    return "Choisissez un jour de retrait.";
  const parsed = new Date(date + "T12:00:00Z");
  if (
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  )
    return "Choisissez un jour de retrait valide.";
  if (date < dateOffset(0, now) || date > dateOffset(PICKUP_MAX_DAYS, now))
    return "Le retrait peut être prévu jusqu’à trois semaines à l’avance.";
  const open = openSlots(date);
  if (!open.length)
    return "La boutique est fermée le lundi. Choisissez un autre jour.";
  const available =
    pickupDays(now).find((day) => day.date === date)?.slots || [];
  if (!available.length)
    return "Prévoyez une demi-journée complète de travail avant le retrait.";
  if (typeof slot !== "string" || !open.includes(slot))
    return "Choisissez un créneau de retrait proposé.";
  if (!available.includes(slot))
    return "Prévoyez une demi-journée complète de travail avant le retrait.";
  return "";
}

export function formatPickupDate(date: string) {
  if (!date || !Number.isFinite(new Date(date + "T12:00:00Z").getTime()))
    return "";
  return new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });
}
