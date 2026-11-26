import { useEffect, useRef, useState } from "react";
import type { ShortageView } from "../../shared/domain/shortages.ts";
import { shortageMoney as money } from "../../shared/domain/shortages.ts";
import { DottedLink } from "../components/ui";
import "../styles/shortages.css";
export default function ShortageChoice() {
  const [token] = useState(() => window.location.hash.slice(1));
  const [data, setData] = useState<ShortageView | null>(null);
  const [choice, setChoice] = useState<"voucher" | "refund" | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const active = useRef(false);
  async function request(decision = false) {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        `/api/shortages/${decision ? "choose" : "access"}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            ...(decision ? { choice, consent } : {}),
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
      const result = await response.json();
      if (!response.ok)
        throw new Error(
          result.message || "Impossible de vérifier votre choix.",
        );
      setData(result);
    } catch (e) {
      setError(
        e instanceof Error && e.name !== "TimeoutError"
          ? e.message
          : "La réponse n’a pas pu être confirmée. Réessayez : votre choix ne sera pas appliqué deux fois.",
      );
    } finally {
      active.current = false;
      setBusy(false);
    }
  }
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) void request();
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return (
    <section className="shortage-page page-pad" aria-busy={busy}>
      <h1>
        pour votre <em>commande</em>
      </h1>
      {data ? (
        <div className="shortage-layout">
          <div>
            <p className="shortage-reference">
              {data.reference}
              {data.simulation ? " · démonstration" : ""}
            </p>
            <h2>
              {data.choice
                ? "votre choix est enregistré"
                : "produits indisponibles"}
            </h2>
            <p>{data.reason}</p>
            <ul className="shortage-items">
              {data.items.map((item) => (
                <li key={item.position}>
                  <span>
                    {item.quantity} × {item.name}
                    <small>{item.option}</small>
                  </span>
                  <span>{money(item.amountCents)}</span>
                </li>
              ))}
            </ul>
            <p className="shortage-total">
              <span>Montant concerné</span>
              <strong>{money(data.amountCents)}</strong>
            </p>
            {!data.choice ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void request(true);
                }}
              >
                <h2>à vous de choisir</h2>
                <div
                  className="shortage-options"
                  role="group"
                  aria-label="Votre solution"
                >
                  <button
                    type="button"
                    aria-pressed={choice === "voucher"}
                    disabled={busy}
                    onClick={() => {
                      setChoice("voucher");
                      setConsent(false);
                    }}
                  >
                    <strong>un bon d’achat</strong>
                    <span>
                      {money(data.amountCents)}, utilisables en plusieurs achats
                      pendant 12 mois.
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={choice === "refund"}
                    disabled={busy}
                    onClick={() => {
                      setChoice("refund");
                      setConsent(false);
                    }}
                  >
                    <strong>un remboursement</strong>
                    <span>
                      Sur le moyen de paiement d’origine. La part réglée par bon
                      est restituée sur ce bon.
                    </span>
                  </button>
                </div>
                {data.simulation && (
                  <p className="shortage-help">
                    Démonstration : aucun remboursement bancaire réel ne sera
                    effectué.
                  </p>
                )}
                <div className="shortage-consent">
                  <input
                    id="shortage-consent"
                    type="checkbox"
                    checked={consent}
                    disabled={busy}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <label htmlFor="shortage-consent">
                    Je confirme ce choix.
                  </label>
                </div>
                <button
                  className="button shortage-submit"
                  disabled={!choice || !consent || busy}
                >
                  {busy ? "Enregistrement…" : "Confirmer mon choix"}
                </button>
              </form>
            ) : (
              <div className="shortage-result" role="status">
                {data.voucher ? (
                  <>
                    <h2>votre bon d’achat</h2>
                    <p className="shortage-code">{data.voucher.code}</p>
                    <button
                      type="button"
                      className="text-link"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(
                            data.voucher!.code,
                          );
                          setCopied(true);
                        } catch {
                          setError("Sélectionnez le code pour le copier.");
                        }
                      }}
                    >
                      {copied ? "Code copié" : "Copier le code"}
                    </button>
                    <p>
                      Solde disponible : {money(data.voucher.balanceCents)}
                      <br />
                      Valable jusqu’au{" "}
                      {new Date(data.voucher.expiresAt).toLocaleDateString(
                        "fr-FR",
                      )}
                      .
                    </p>
                  </>
                ) : (
                  <>
                    <h2>
                      {data.state === "needs_review"
                        ? "la boutique prend le relais"
                        : data.simulation
                          ? "remboursement simulé"
                          : "remboursement en cours"}
                    </h2>
                    <p>
                      {data.state === "needs_review"
                        ? "Votre bon d’origine nécessite une vérification. La boutique vous contactera pour finaliser le traitement."
                        : data.simulation
                          ? "Votre choix est conservé pour cette démonstration. Aucun remboursement carte réel n’a eu lieu."
                          : "Votre demande est enregistrée. La part carte sera confirmée après traitement par le prestataire."}
                    </p>
                    {data.cardCents > 0 && (
                      <p>Part carte : {money(data.cardCents)}</p>
                    )}
                    {data.restoredCents > 0 && (
                      <p>
                        Part bon d’origine : {money(data.restoredCents)}
                        {data.state === "resolved"
                          ? " restitués"
                          : " à restituer"}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
            <p className="shortage-help">
              Besoin d’aide ?{" "}
              <a className="text-link" href="tel:0146642610">
                01 46 64 26 10
              </a>
            </p>
          </div>
          <aside>
            <h2>votre retrait</h2>
            <p>
              Ce choix concerne les produits signalés ci-dessus. Pour modifier
              votre retrait, contactez la boutique.
            </p>
            <DottedLink to="/la-maison">Contacter la boutique</DottedLink>
          </aside>
        </div>
      ) : (
        !error && <p role="status">Chargement de votre dossier…</p>
      )}
      {error && (
        <div className="shortage-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            className="text-link"
            disabled={busy}
            onClick={() => void request()}
          >
            Vérifier le dossier
          </button>
        </div>
      )}
    </section>
  );
}
