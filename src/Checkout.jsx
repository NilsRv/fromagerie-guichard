import { MAX_COMMENT_LENGTH } from "./domain/constants";
import {
  customizationSummary,
  selectionName,
  selectionTotal,
} from "./domain/customization";
import { pickupDays, pickupError, slotHours } from "./domain/pickup";
import { useCheckoutValidation } from "./hooks/useCheckoutValidation";
import { CheckoutFieldError } from "./components/CheckoutFieldError";
import { PaymentCard } from "./components/PaymentCard";
import { PickupDaySelector } from "./components/PickupDaySelector";
import { MealHelp } from "./components/MealHelp";
import { useDiscount } from "./hooks/useDiscount";
import { OrderSummary } from "./components/OrderSummary";
import { formatPrice } from "./catalog";
import { useState, useRef, useEffect, useMemo, useLayoutEffect } from "react";
import { Phone, Check, Download } from "lucide-react";
export { dateOffset } from "./domain/pickup";

export function Checkout({
  cart,
  onBack,
  onSubmitted,
  draft = {},
  onDraftChange,
}) {
  const validation = useCheckoutValidation();
  const [name, setName] = useState(draft.name || "");
  const [phone, setPhone] = useState(() =>
    (draft.phone || "").replace(/[^0-9+]/g, ""),
  );
  const [email, setEmail] = useState(draft.email || "");
  const [now, setNow] = useState(() => new Date());
  const choices = useMemo(() => pickupDays(now), [now]);
  const [date, setDate] = useState(
    () => draft.date || pickupDays()[0]?.date || "",
  );
  const [slot, setSlot] = useState(
    () => draft.slot || pickupDays()[0]?.slots[0] || "",
  );
  const [note, setNote] = useState(draft.note || "");
  const noteField = useRef(null);
  useLayoutEffect(() => {
    const field = noteField.current;
    if (!field) return;
    function resize() {
      field.style.height = "auto";
      const style = getComputedStyle(field);
      const borders =
        parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth);
      field.style.height = `${field.scrollHeight + borders}px`;
    }
    resize();
    let width = field.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = field.getBoundingClientRect().width;
      if (nextWidth !== width) {
        width = nextWidth;
        resize();
      }
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, [note]);

  const [billingAddress, setBillingAddress] = useState(
    draft.billingAddress || {
      address: "",
      line2: "",
      postalCode: "",
      city: "",
      country: "France",
    },
  );
  const [consent, setConsent] = useState(draft.consent || false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const id = useRef(draft.requestId || crypto.randomUUID());
  const discount = useDiscount(cart, draft.discountCode);
  useEffect(() => {
    onDraftChange?.({
      name,
      phone,
      email,
      date,
      slot,
      note,
      consent,
      billingAddress,
      discountCode: discount.code,
      requestId: id.current,
    });
  }, [
    name,
    phone,
    email,
    date,
    slot,
    note,
    consent,
    billingAddress,
    discount.code,
    onDraftChange,
  ]);
  const slots = choices.find((day) => day.date === date)?.slots || [];
  const problem = pickupError(date, slot, now);
  const total = discount.quote?.total ?? selectionTotal(cart);
  const first = choices[0];
  useEffect(() => {
    const refresh = () => setNow(new Date());
    const timer = setInterval(refresh, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  function chooseDate(next) {
    setDate(next);
    setSlot(choices.find((day) => day.date === next)?.slots[0] || "");
    setError("");
  }
  function advanceField(event) {
    if (
      event.key !== "Enter" ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229 ||
      !event.target.matches(
        'input:not([type="checkbox"]):not([type="radio"]):not([readonly])',
      )
    )
      return;
    event.preventDefault();
    const fields = [
      ...event.currentTarget.querySelectorAll(
        'input:not([type="checkbox"]):not([type="radio"]):not([readonly]), select, textarea, [data-pickup-day]',
      ),
    ].filter(
      (field) =>
        !field.matches(':disabled, [type="hidden"]') &&
        field.tabIndex >= 0 &&
        field.getClientRects().length,
    );
    fields[fields.indexOf(event.target) + 1]?.focus();
  }
  async function submit(event) {
    event.preventDefault();
    if (busy || discount.loading) return;
    if (!validation.validate(event.currentTarget)) return;
    const fresh = new Date();
    setNow(fresh);
    const latestProblem = pickupError(date, slot, fresh);
    if (latestProblem) {
      setError(latestProblem);
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestId: id.current,
          name,
          phone,
          email,
          date,
          slot,
          note,
          consent,
          billingAddress,
          discountCode: discount.code || undefined,
          payment: {
            method: total === 0 ? "none" : "card",
            mode: "simulation",
          },
          items: cart,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const result = await res.json();
      if (!res.ok)
        throw new Error(result.message || "Une erreur est survenue.");
      onSubmitted({
        ...result,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        date,
        slot,
        items: cart,
        billingAddress: { ...billingAddress, name: name.trim() },
        note,
      });
    } catch (e) {
      discount.refresh();
      setError(
        e.name === "TimeoutError"
          ? "La réponse prend trop de temps. Réessayez : votre demande ne sera pas enregistrée deux fois."
          : e.message === "Failed to fetch"
            ? "Connexion interrompue. Réessayez ou appelez le 01 46 64 26 10."
            : e.message,
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="checkout"
      onSubmit={submit}
      noValidate
      onBlur={validation.onBlur}
      onChange={validation.onChange}
      onKeyDown={advanceField}
      onMouseDown={(event) => {
        if (
          event.button !== 0 ||
          event.target.closest(
            'input, textarea, select, button, a, label:not([for]), [role="button"]',
          )
        )
          return;
        // Text must keep its native drag-to-select behavior. Only prevent
        // proximity focus when the pointer actually lands in empty space.
        const walker = document.createTreeWalker(
          event.target,
          NodeFilter.SHOW_TEXT,
        );
        const range = document.createRange();
        let text;
        while ((text = walker.nextNode())) {
          range.selectNodeContents(text);
          if (
            [...range.getClientRects()].some(
              (rect) =>
                event.clientX >= rect.left &&
                event.clientX <= rect.right &&
                event.clientY >= rect.top &&
                event.clientY <= rect.bottom,
            )
          )
            return;
        }
        event.preventDefault();
        window.getSelection()?.removeAllRanges();
        const active = document.activeElement;
        if (active?.matches("input, textarea, select")) active.blur();
      }}
      onClick={(event) => {
        if (event.target.closest("label[for]")) event.preventDefault();
        // Keep native text selection, while dismissing nearby-field focus
        // when the click lands outside a control.
        if (
          !event.target.closest(
            'input, textarea, select, button, a, label:not([for]), [role="button"]',
          )
        ) {
          const active = document.activeElement;
          if (active?.matches("input, textarea, select")) active.blur();
        }
      }}
      aria-busy={busy}
    >
      <div className="checkout-layout">
        <div className="checkout-main">
          <fieldset className="checkout-section" disabled={busy}>
            <legend>vos coordonnées</legend>
            <label htmlFor="customer-name">nom et prénom</label>
            <input
              autoComplete="name"
              id="customer-name"
              {...validation.field("customer-name")}
              required
              minLength={2}
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <CheckoutFieldError
              id="customer-name"
              error={validation.errors["customer-name"]}
            />
            <label htmlFor="customer-email">adresse e-mail</label>
            <input
              type="email"
              autoComplete="email"
              inputMode="email"
              id="customer-email"
              {...validation.field("customer-email")}
              placeholder="nom@exemple.com"
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            <CheckoutFieldError
              id="customer-email"
              error={validation.errors["customer-email"]}
            />
            <div className="checkout-label-help">
              <label htmlFor="customer-phone">téléphone</label>
              <MealHelp
                tabIndex={-1}
                label="Pourquoi votre numéro de téléphone ?"
              >
                Pour vous joindre au sujet de votre retrait.
              </MealHelp>
            </div>
            <input
              type="tel"
              autoComplete="tel"
              inputMode="tel"
              id="customer-phone"
              {...validation.field("customer-phone")}
              required
              minLength={9}
              maxLength={25}
              placeholder="0612345678"
              value={phone}
              onChange={(event) =>
                setPhone(event.target.value.replace(/[^0-9+]/g, ""))
              }
            />
            <CheckoutFieldError
              id="customer-phone"
              error={validation.errors["customer-phone"]}
            />
          </fieldset>
          <fieldset className="checkout-section" disabled={busy}>
            <legend>
              <span className="checkout-legend-help">
                votre créneau
                <MealHelp
                  tabIndex={-1}
                  label="Comprendre les délais de retrait"
                >
                  Une demi-journée complète de préparation, jusqu’à trois
                  semaines à l’avance.
                </MealHelp>
              </span>
            </legend>
            <div className="checkout-pickup">
              <PickupDaySelector
                value={date}
                days={choices}
                disabled={busy}
                invalid={Boolean(problem)}
                onChange={chooseDate}
              />
              {problem && (
                <p className="field-error" id="pickup-date-error" role="status">
                  {problem}
                </p>
              )}
              <fieldset className="checkout-slots">
                <legend>créneaux disponibles</legend>
                <div className="checkout-slot-options">
                  {["Matin", "Après-midi"].map((label) => (
                    <label className="checkout-slot" key={label}>
                      <input
                        type="radio"
                        name="pickup-slot"
                        value={label}
                        checked={slot === label}
                        disabled={!slots.includes(label)}
                        onChange={() => setSlot(label)}
                        required
                      />
                      <span>
                        <strong>{label.toLocaleLowerCase("fr-FR")}</strong>
                        <small>{slotHours(date, label) || "Fermé"}</small>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
            {first && problem && (
              <button
                className="checkout-first-slot"
                type="button"
                onClick={() => chooseDate(first.date)}
              >
                Premier retrait : {formatPickupDate(first.date)} ·{" "}
                {first.slots[0].toLocaleLowerCase("fr-FR")}
              </button>
            )}
          </fieldset>
          {total > 0 && (
            <fieldset
              className="checkout-section checkout-payment"
              disabled={busy}
            >
              <legend>paiement</legend>
              <PaymentCard validation={validation} />
            </fieldset>
          )}
          <fieldset
            className="checkout-section checkout-billing"
            disabled={busy}
          >
            <legend>adresse de facturation</legend>
            <label htmlFor="billing-country">pays</label>
            <input
              id="billing-country"
              {...validation.field("billing-country")}
              autoComplete="billing country-name"
              required
              minLength={2}
              maxLength={80}
              value={billingAddress.country}
              onChange={(event) =>
                setBillingAddress((current) => ({
                  ...current,
                  country: event.target.value,
                }))
              }
            />
            <CheckoutFieldError
              id="billing-country"
              error={validation.errors["billing-country"]}
            />
            <label htmlFor="billing-address">adresse</label>
            <input
              id="billing-address"
              {...validation.field("billing-address")}
              autoComplete="billing address-line1"
              required
              minLength={2}
              maxLength={200}
              value={billingAddress.address}
              onChange={(event) =>
                setBillingAddress((current) => ({
                  ...current,
                  address: event.target.value,
                }))
              }
            />
            <CheckoutFieldError
              id="billing-address"
              error={validation.errors["billing-address"]}
            />
            <label htmlFor="billing-line2">
              complément d’adresse <span>facultatif</span>
            </label>
            <input
              id="billing-line2"
              {...validation.field("billing-line2")}
              autoComplete="billing address-line2"
              maxLength={200}
              value={billingAddress.line2}
              onChange={(event) =>
                setBillingAddress((current) => ({
                  ...current,
                  line2: event.target.value,
                }))
              }
            />
            <CheckoutFieldError
              id="billing-line2"
              error={validation.errors["billing-line2"]}
            />
            <div className="checkout-field-pair">
              <div>
                <label htmlFor="billing-postal-code">code postal</label>
                <input
                  id="billing-postal-code"
                  {...validation.field("billing-postal-code")}
                  autoComplete="billing postal-code"
                  required
                  minLength={2}
                  maxLength={12}
                  value={billingAddress.postalCode}
                  onChange={(event) =>
                    setBillingAddress((current) => ({
                      ...current,
                      postalCode: event.target.value,
                    }))
                  }
                />
                <CheckoutFieldError
                  id="billing-postal-code"
                  error={validation.errors["billing-postal-code"]}
                />
              </div>
              <div>
                <label htmlFor="billing-city">ville</label>
                <input
                  id="billing-city"
                  {...validation.field("billing-city")}
                  autoComplete="billing address-level2"
                  required
                  minLength={2}
                  maxLength={100}
                  value={billingAddress.city}
                  onChange={(event) =>
                    setBillingAddress((current) => ({
                      ...current,
                      city: event.target.value,
                    }))
                  }
                />
                <CheckoutFieldError
                  id="billing-city"
                  error={validation.errors["billing-city"]}
                />
              </div>
            </div>
          </fieldset>
          <div className="checkout-note">
            <label htmlFor="pickup-note">
              pour votre retrait <span>facultatif</span>
            </label>
            <textarea
              id="pickup-note"
              ref={noteField}
              rows={2}
              maxLength={MAX_COMMENT_LENGTH}
              placeholder="Une information à nous transmettre…"
              value={note}
              disabled={busy}
              onChange={(event) => setNote(event.target.value)}
            />
          </div>
          <p className="checkout-privacy">
            Vos coordonnées servent à traiter cette demande.{" "}
            <a
              href="/informations#vos-donnees"
              target="_blank"
              rel="noreferrer"
            >
              Confidentialité
            </a>
          </p>
          <div className="checkout-bottom">
            <label className="consent">
              <input
                type="checkbox"
                id="customer-consent"
                {...validation.field("customer-consent")}
                required
                checked={consent}
                disabled={busy}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>
                J’accepte d’être contacté·e pour confirmer cette demande de
                retrait.
              </span>
            </label>
            <CheckoutFieldError
              id="customer-consent"
              error={validation.errors["customer-consent"]}
            />
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="button"
              disabled={busy || discount.loading || Boolean(problem)}
            >
              {busy
                ? "Traitement en cours…"
                : total === 0
                  ? "Confirmer ma commande"
                  : "Confirmer et payer ma commande"}
            </button>
          </div>
        </div>
        <OrderSummary
          cart={cart}
          onEdit={onBack}
          payment={discount.quote}
          discount={discount}
          disabled={busy}
        />
      </div>
    </form>
  );
}
export function formatPickupDate(date) {
  if (!date || !Number.isFinite(new Date(date + "T12:00:00Z").getTime()))
    return "";
  return new Date(date + "T12:00:00Z").toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/Paris",
  });
}

export function Receipt({ receipt, onClose }) {
  function download() {
    const billing = receipt.billingAddress;
    const billingText = billing
      ? `Facturation : ${billing.name}, ${billing.address}${billing.line2 ? `, ${billing.line2}` : ""}, ${billing.postalCode} ${billing.city}, ${billing.country}\n`
      : "";
    const paymentText =
      receipt.payment?.method === "none"
        ? "Aucun paiement requis"
        : "Paiement simulé";
    const codeText = receipt.payment?.code
      ? `Code : ${receipt.payment.code}\nRéduction : ${formatPrice(receipt.payment.discount || 0)}\nBon d’achat : ${formatPrice(receipt.payment.creditApplied || 0)}\n`
      : "";
    const text = `FROMAGERIE GUICHARD\nCommande de démonstration ${receipt.reference} — ${paymentText}\nRetrait souhaité : ${receipt.date}, ${receipt.slot}\n${paymentText} : ${formatPrice(receipt.payment?.amount ?? selectionTotal(receipt.items))} — aucun débit\n${codeText}${receipt.email ? `E-mail : ${receipt.email}\n` : ""}${billingText}\n${receipt.items.map((x) => `${x.quantity} × ${selectionName(x)} — ${x.option}${x.customization ? ` — ${customizationSummary(x.customization)}` : ""}`).join("\n")}\n${receipt.note ? `\nNote : ${receipt.note}` : ""}\n\nDisponibilité, prix et horaire à confirmer avec la boutique.\n18 rue Guichard, 94230 Cachan — 01 46 64 26 10\n`;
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
        {receipt.payment?.method === "none"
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
