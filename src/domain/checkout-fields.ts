const requiredMessages: Record<string, string> = {
  "customer-name": "Indiquez votre nom et votre prénom.",
  "customer-email": "Indiquez votre adresse e-mail.",
  "customer-phone": "Indiquez votre numéro de téléphone.",
  "billing-country": "Indiquez votre pays.",
  "billing-address": "Indiquez votre adresse.",
  "billing-postal-code": "Indiquez votre code postal.",
  "billing-city": "Indiquez votre ville.",
  "customer-consent": "Votre accord est nécessaire pour confirmer la commande.",
};

/**
 * @param {string} id
 * @param {unknown} rawValue
 * @param {{ checked?: boolean, country?: string, now?: Date }} [options]
 * @returns {string}
 */
export function checkoutFieldError(
  id: string,
  rawValue: unknown,
  {
    checked,
    country = "France",
    now = new Date(),
  }: {
    checked?: boolean;
    country?: string;
    now?: Date;
  } = {},
) {
  if (id === "customer-consent") return checked ? "" : requiredMessages[id];
  const value = String(rawValue || "").trim();
  if (!value) return requiredMessages[id] || "";
  if (id === "customer-name" && value.length < 2)
    return "Indiquez un nom d’au moins 2 caractères.";
  if (id === "customer-email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return "Vérifiez l’adresse e-mail, par exemple nom@exemple.com.";
  if (id === "customer-phone" && !/^\+?\d{9,24}$/.test(value))
    return "Indiquez au moins 9 chiffres, avec un + uniquement au début.";
  if (
    ["billing-country", "billing-address", "billing-city"].includes(id) &&
    value.length < 2
  )
    return "Précisez ce champ avec au moins 2 caractères.";
  if (id === "billing-postal-code") {
    if (/^(france|fr)$/i.test(country.trim()) && !/^\d{5}$/.test(value))
      return "Le code postal doit contenir 5 chiffres.";
    if (!/^[\p{L}\d -]{2,12}$/u.test(value))
      return "Vérifiez votre code postal.";
  }
  if (id === "card-number" && !/^\d{13,19}$/.test(value.replace(/\s/g, "")))
    return "Vérifiez les chiffres du numéro de carte.";
  if (id === "card-expiry") {
    const match = value.match(/^(\d{2})\s*\/\s*(\d{2})$/);
    if (!match || Number(match[1]) < 1 || Number(match[1]) > 12)
      return "Indiquez une date au format MM / AA.";
    if (
      2000 + Number(match[2]) < now.getFullYear() ||
      (2000 + Number(match[2]) === now.getFullYear() &&
        Number(match[1]) < now.getMonth() + 1)
    )
      return "La date d’expiration est dépassée.";
  }
  if (id === "card-cvc" && !/^\d{3,4}$/.test(value))
    return "Indiquez les 3 ou 4 chiffres du cryptogramme.";
  return "";
}
