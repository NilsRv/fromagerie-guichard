import { isDiscountQuote, responseMessage } from "../api/contracts";
import type { CartLine, DiscountQuote } from "../../shared/domain/types";
import { catalogRevision } from "../../shared/catalog";
import { refreshCatalog } from "../catalog-client";
import { useEffect, useRef, useState } from "react";

export function useDiscount(cart: CartLine[], initialCode = "") {
  const [code, setCode] = useState(initialCode);
  const [input, setInput] = useState(initialCode);
  const [quote, setQuote] = useState<
    (DiscountQuote & { cartKey: string; catalogKey: number }) | null
  >(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(initialCode));
  const [attempt, setAttempt] = useState(0);
  const controller = useRef<AbortController>(null);
  const cartKey = JSON.stringify(cart);
  const catalogKey = catalogRevision();
  useEffect(() => {
    controller.current?.abort();
    if (!code) {
      setQuote(null);
      setLoading(false);
      return;
    }
    const request = new AbortController();
    controller.current = request;
    setLoading(true);
    setError("");
    setQuote(null);
    fetch("/api/discounts/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        items: JSON.parse(cartKey),
        catalogRevision: catalogKey,
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
    })
      .then(async (response) => {
        const result: unknown = await response.json();
        if (!response.ok) {
          if (response.status === 409) await refreshCatalog().catch(() => {});
          throw new Error(
            responseMessage(result, "Impossible de vérifier ce code."),
          );
        }
        if (!isDiscountQuote(result) || result.code !== code)
          throw new Error("Impossible de vérifier ce code.");
        if (!request.signal.aborted)
          setQuote({ ...result, cartKey, catalogKey });
      })
      .catch((cause: unknown) => {
        const error =
          cause instanceof Error
            ? cause
            : new Error("Impossible de vérifier ce code.");
        if (request.signal.aborted) return;
        setError(
          error.message === "Failed to fetch"
            ? "Connexion interrompue. Réessayez."
            : error.message,
        );
        setCode("");
      })
      .finally(() => {
        if (!request.signal.aborted) setLoading(false);
      });
    return () => request.abort();
  }, [code, cartKey, catalogKey, attempt]);
  const currentQuote =
    quote?.cartKey === cartKey &&
    quote.code === code &&
    quote.catalogKey === catalogKey
      ? quote
      : null;
  return {
    input,
    setInput,
    error,
    code: currentQuote?.code || "",
    quote: currentQuote,
    loading: loading || Boolean(code && !currentQuote),
    apply() {
      const next = input.trim().toUpperCase();
      if (!next) {
        setError("Indiquez votre code.");
        return;
      }
      controller.current?.abort();
      setInput(next);
      setError("");
      setLoading(true);
      setQuote(null);
      setCode(next);
      setAttempt((value) => value + 1);
    },
    refresh() {
      if (!code) return;
      controller.current?.abort();
      setLoading(true);
      setQuote(null);
      setAttempt((value) => value + 1);
    },
    remove() {
      controller.current?.abort();
      setCode("");
      setInput("");
      setQuote(null);
      setError("");
      setLoading(false);
    },
  };
}
