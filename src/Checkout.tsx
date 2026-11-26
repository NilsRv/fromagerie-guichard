import {
  isOrderConfirmation,
  isPickupAvailability,
  responseMessage,
} from "./api/contracts";
import type { FormEvent } from "react";
import type { CartLine } from "../shared/domain/types";
import type { CheckoutDraft, CheckoutReceipt } from "./types";
import { getRuntime } from "./runtime";
import {
  catalogRevision,
  getCatalogError,
  lineAvailable,
} from "../shared/catalog";
import { refreshCatalog } from "./catalog-client";
import { MAX_COMMENT_LENGTH } from "../shared/domain/constants";
import { selectionTotal } from "../shared/domain/customization";
import { pickupDays, pickupError, slotHours } from "../shared/domain/pickup";
import { useCheckoutValidation } from "./hooks/useCheckoutValidation";
import { CheckoutFieldError } from "./components/CheckoutFieldError";
import { PaymentCard } from "./components/PaymentCard";
import { PickupDaySelector } from "./components/PickupDaySelector";
import { MealHelp } from "./components/MealHelp";
import { useDiscount } from "./hooks/useDiscount";
import { OrderSummary } from "./components/OrderSummary";
import { useState, useRef, useEffect, useMemo } from "react";
import { useAutoResizeTextarea } from "./hooks/useAutoResizeTextarea";
import { checkoutFormInteractions } from "./components/checkout/form-interactions";
import { BillingAddress } from "./components/checkout/BillingAddress";
import { formatPickupDate } from "../shared/domain/pickup";

type PickupDay = ReturnType<typeof pickupDays>[number];

export function Checkout({
  cart,
  onBack,
  onSubmitted,
  draft = {},
  onDraftChange,
}: {
  cart: CartLine[];
  onBack: () => void;
  onSubmitted: (receipt: CheckoutReceipt) => void;
  draft?: CheckoutDraft;
  onDraftChange?: (draft: CheckoutDraft) => void;
}) {
  const validation = useCheckoutValidation();
  const [name, setName] = useState(draft.name || "");
  const [phone, setPhone] = useState(() =>
    (draft.phone || "").replace(/[^0-9+]/g, ""),
  );
  const [email, setEmail] = useState(draft.email || "");
  const [now, setNow] = useState(() => new Date());
  const [availability, setAvailability] = useState<PickupDay[] | null>(null);
  const [availabilityError, setAvailabilityError] = useState("");
  const choices = useMemo(
    () =>
      pickupDays(now)
        .map((day) => ({
          ...day,
          slots: day.slots.filter(
            (slot) =>
              availability === null ||
              availability.some(
                (open) => open.date === day.date && open.slots.includes(slot),
              ),
          ),
        }))
        .filter((day) => day.slots.length),
    [now, availability],
  );
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/pickup/availability", { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok)
          throw new Error(
            "Disponibilités momentanément indisponibles. Réessayez.",
          );
        const days: unknown = await res.json();
        if (!isPickupAvailability(days))
          throw new Error(
            "Disponibilités momentanément indisponibles. Réessayez.",
          );
        setAvailability(days);
        setAvailabilityError("");
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setAvailabilityError(
            "Impossible de vérifier les créneaux. Réessayez dans un instant.",
          );
      });
    return () => controller.abort();
  }, [now]);
  const [date, setDate] = useState(() => draft.date || choices[0]?.date || "");
  const [slot, setSlot] = useState(
    () => draft.slot || choices[0]?.slots[0] || "",
  );
  const [note, setNote] = useState(draft.note || "");
  const noteField = useAutoResizeTextarea(note);

  const [billingAddress, setBillingAddress] = useState({
    address: "",
    line2: "",
    postalCode: "",
    city: "",
    country: "France",
    ...draft.billingAddress,
  });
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
  function chooseDate(next: string) {
    setDate(next);
    setSlot(choices.find((day) => day.date === next)?.slots[0] || "");
    setError("");
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      busy ||
      !getRuntime().checkoutEnabled ||
      discount.loading ||
      getCatalogError() ||
      cart.some((line) => !lineAvailable(line))
    )
      return;
    if (!validation.validate(event.currentTarget)) return;
    const fresh = new Date();
    setNow(fresh);
    const latestProblem = pickupError(date, slot, fresh);
    if (availabilityError || availability === null) {
      setError(
        availabilityError ||
          "Vérification des créneaux en cours. Réessayez dans un instant.",
      );
      return;
    }
    if (!choices.some((day) => day.date === date && day.slots.includes(slot))) {
      setError("Ce créneau n’est plus disponible. Choisissez un autre moment.");
      return;
    }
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
          catalogRevision: catalogRevision(),
          name,
          phone,
          email,
          date,
          slot,
          note,
          consent,
          billingAddress,
          discountCode: discount.code || undefined,
          expectedTotal: total,
          payment: {
            method: total === 0 ? "none" : "card",
            mode: "simulation",
          },
          items: cart,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const result: unknown = await res.json();
      if (!res.ok) {
        if (res.status === 409 || res.status === 400)
          await refreshCatalog().catch(() => {});
        throw new Error(responseMessage(result, "Une erreur est survenue."));
      }
      if (!isOrderConfirmation(result))
        throw new Error(
          "La confirmation n’a pas pu être vérifiée. Réessayez : votre commande ne sera pas enregistrée deux fois.",
        );
      onSubmitted({
        ...result,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        date,
        slot,
        items: result.items,
        billingAddress: { ...billingAddress, name: name.trim() },
        note,
      });
    } catch (cause) {
      const e =
        cause instanceof Error ? cause : new Error("Une erreur est survenue.");
      setNow(new Date());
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
      {...checkoutFormInteractions}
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
          <BillingAddress
            value={billingAddress}
            onChange={setBillingAddress}
            validation={validation}
            disabled={busy}
          />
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
              <span>Confidentialité</span>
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
            {!getRuntime().checkoutEnabled && (
              <p className="form-error" role="alert">
                La prise de commande est momentanément indisponible.
              </p>
            )}
            {cart.some((line) => !lineAvailable(line)) && (
              <p className="form-error" role="alert">
                Un article ou un accompagnement est indisponible. Modifiez votre
                sélection avant de continuer.
              </p>
            )}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="button"
              disabled={
                !getRuntime().checkoutEnabled ||
                busy ||
                discount.loading ||
                Boolean(problem) ||
                Boolean(getCatalogError()) ||
                cart.some((line) => !lineAvailable(line))
              }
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
