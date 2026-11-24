import type { CheckoutReceipt } from "../types";
import { Phone, Check, Download } from "lucide-react";
import { formatPrice } from "../../shared/catalog";
import {
  customizationSummary,
  selectionName,
} from "../../shared/domain/customization";
import { formatPickupDate } from "../../shared/domain/pickup";

export function Receipt({
  receipt,
  onClose,
}: {
  receipt: CheckoutReceipt;
  onClose: () => void;
}) {
  function download() {
    const billing = receipt.billingAddress;
    const billingText = billing
      ? `Facturation : ${billing.name}, ${billing.address}${billing.line2 ? `, ${billing.line2}` : ""}, ${billing.postalCode} ${billing.city}, ${billing.country}\n`
      : "";
    const paymentText =
      receipt.payment.method === "none"
        ? "Aucun paiement requis"
        : "Paiement simulé";
    const codeText = receipt.payment.code
      ? `Code : ${receipt.payment.code}\nRéduction : ${formatPrice(receipt.payment.discount || 0)}\nBon d’achat : ${formatPrice(receipt.payment.creditApplied || 0)}\n`
      : "";
    const text = `FROMAGERIE GUICHARD\nCommande de démonstration ${receipt.reference} — ${paymentText}\nRetrait souhaité : ${receipt.date}, ${receipt.slot}\n${paymentText} : ${formatPrice(receipt.payment.amount)} — aucun débit\n${codeText}${receipt.email ? `E-mail : ${receipt.email}\n` : ""}${billingText}\n${receipt.items.map((x) => `${x.quantity} × ${selectionName(x)} — ${x.option}${x.customization ? ` — ${customizationSummary(x.customization)}` : ""}`).join("\n")}\n${receipt.note ? `\nNote : ${receipt.note}` : ""}\n\nDisponibilité, prix et horaire à confirmer avec la boutique.\n18 rue Guichard, 94230 Cachan — 01 46 64 26 10\n`;
    const url = URL.createObjectURL(
      new Blob([text], { type: "text/plain;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = `guichard-${receipt.reference}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <div className="receipt">
      <span className="receipt-check">
        <Check size={30} />
      </span>
      <span className="eyebrow">{receipt.reference}</span>
      <h3>
        Votre commande
        <br />
        est <em>enregistrée</em>
      </h3>
      <p className="receipt-demo">
        {receipt.payment.method === "none"
          ? "Aucun paiement requis"
          : "Paiement simulé · aucun débit"}
      </p>
      <p>
        La boutique vous contactera pour confirmer votre sélection et votre
        retrait.
      </p>
      <div className="receipt-date">
        <span>RETRAIT SOUHAITÉ</span>
        <strong>
          {formatPickupDate(receipt.date)} · {receipt.slot}
        </strong>
      </div>
      {receipt.email && <p className="receipt-email">{receipt.email}</p>}
      {receipt.billingAddress && (
        <div className="receipt-billing">
          <span>facturation</span>
          <p>
            {receipt.billingAddress.name}
            <br />
            {receipt.billingAddress.address}
            <br />
            {receipt.billingAddress.line2 && (
              <>
                {receipt.billingAddress.line2}
                <br />
              </>
            )}
            {receipt.billingAddress.postalCode} {receipt.billingAddress.city}
            <br />
            {receipt.billingAddress.country}
          </p>
        </div>
      )}
      <a href="tel:+33146642610" className="text-link">
        Un renseignement ? Appelez-nous <Phone size={16} />
      </a>
      <button className="download-selection" onClick={download}>
        <Download size={17} /> Télécharger mon récapitulatif
      </button>
      <button className="button" onClick={onClose}>
        Continuer la visite{" "}
      </button>
    </div>
  );
}
