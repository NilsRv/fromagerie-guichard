import { formatPickupDate, slotHours } from "../../shared/domain/pickup.ts";
import {
  selectionName,
  selectionFormat,
  customizationSummary,
} from "../../shared/domain/customization.ts";
import type { StoredOrder } from "../../shared/domain/types.ts";
import type { EmailContent, EmailEvent } from "./types.ts";
const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ]!,
  );
const money = (value: number) =>
  value.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
export function renderOrderEmail(
  event: EmailEvent,
  order: StoredOrder,
  siteURL?: string,
): EmailContent {
  const shop = event === "accepted_shop";
  const title =
    event === "ready"
      ? "votre commande est prête"
      : event === "cancelled"
        ? "votre commande est annulée"
        : shop
          ? "une nouvelle commande"
          : "votre commande est confirmée";
  const introduction =
    event === "ready"
      ? "Votre commande est prête. Retrouvez-nous au créneau prévu."
      : event === "cancelled"
        ? "Votre commande a été annulée. La boutique vous précisera le traitement financier applicable ; ce message ne confirme aucun remboursement."
        : shop
          ? `Une commande de ${order.name} est enregistrée pour le retrait.`
          : `Bonjour ${order.name}, votre commande est enregistrée. Voici votre récapitulatif.`;
  const lines = order.items.map(
    (item) =>
      `${item.quantity} × ${["plateau", "raclette", "fondue"].includes(item.id) ? selectionName(item) : item.name} · ${selectionFormat(item) || item.option}${item.unitPrice !== undefined ? ` · ${money(item.unitPrice * item.quantity)}` : ""}${item.customization ? `\n${customizationSummary(item.customization)}` : ""}${item.supplementToConfirm ? "\nSupplément à confirmer avec la boutique." : ""}`,
  );
  const paragraphs = [
    ...(order.payment.mode === "simulation"
      ? ["DÉMONSTRATION — aucun paiement réel ni commande réelle à préparer."]
      : []),
    introduction,
    `Commande ${order.reference}`,
    `Retrait : ${formatPickupDate(order.date)} · ${order.slot.toLowerCase()}\n${slotHours(order.date, order.slot)}\n18 rue Guichard, 94230 Cachan`,
    ...lines,
    `Sous-total : ${money(order.payment.subtotal)}${order.payment.discount ? `\nRéduction : -${money(order.payment.discount)}` : ""}\nTotal de la commande : ${money(order.payment.subtotal - order.payment.discount)}${order.payment.creditApplied ? `\nRéglé par bon : ${money(order.payment.creditApplied)}` : ""}\n${order.payment.mode === "simulation" ? "Complément simulé" : "Complément carte"} : ${money(order.payment.amount)}`,
    ...(order.note ? [`Pour votre retrait : ${order.note}`] : []),
    ...(shop
      ? [
          `Client : ${order.name}\n${order.email}\n${order.phone}`,
          ...(siteURL
            ? [`Gestion boutique : ${new URL("/gestion", siteURL).href}`]
            : []),
        ]
      : ["Une question ? Appelez la boutique au 01 46 64 26 10."]),
  ];
  return renderNotice(
    `${order.payment.mode === "simulation" ? "[DÉMO] " : ""}${event === "ready" ? "Commande prête" : event === "cancelled" ? "Commande annulée" : shop ? "Nouvelle commande" : "Confirmation"} · ${order.reference}`,
    title,
    paragraphs,
  );
}

export function renderNotice(
  subject: string,
  title: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): EmailContent {
  if (action && !["http:", "https:"].includes(new URL(action.url).protocol))
    throw new Error("Lien de notification invalide.");
  return {
    subject,
    text: `FROMAGERIE GUICHARD\n\n${title}\n\n${paragraphs.join("\n\n")}`,
    html: `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f3f2e9;color:#513a31;font-family:Arial,sans-serif"><main style="max-width:600px;margin:auto;padding:36px 24px"><p style="font-size:15px;font-weight:bold">FROMAGERIE GUICHARD</p><h1 style="font:normal 34px Georgia,serif;margin:32px 0">${escape(title)}</h1>${paragraphs.map((value) => (action && value === action.url ? `<p style="margin:28px 0"><a href="${escape(action.url)}" style="display:inline-block;border:2px dotted #bfb3a4;padding:16px 24px;color:#513a31;font:normal 20px Georgia,serif;text-decoration:none">${escape(action.label)}</a></p>` : `<p style="font-size:15px;line-height:1.7;margin:20px 0">${escape(value).replace(/\n/g, "<br>")}</p>`)).join("")}<p style="border-top:2px dotted #bfb3a4;padding-top:24px;font-size:12px">Fromagerie Guichard · Cachan</p></main></body></html>`,
  };
}
