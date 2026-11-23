export const validEmail = (value: string) =>
  value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export type DeliveryConfig = {
  mode: "sandbox" | "live";
  apiKey: string;
  sender: string;
  shopRecipient: string;
  testRecipient?: string;
};
export function emailConfig(): DeliveryConfig | undefined {
  const mode = process.env.EMAIL_DELIVERY_MODE ?? "disabled";
  if (mode === "disabled") return undefined;
  if (mode !== "sandbox" && mode !== "live")
    throw new Error(
      "EMAIL_DELIVERY_MODE doit valoir disabled, sandbox ou live.",
    );
  const apiKey = process.env.BREVO_API_KEY ?? "";
  const sender = process.env.BREVO_SENDER_EMAIL ?? "";
  const shopRecipient = process.env.SHOP_NOTIFICATION_EMAIL ?? "";
  const testRecipient = process.env.EMAIL_TEST_RECIPIENT;
  if (
    !apiKey ||
    !validEmail(sender) ||
    !validEmail(shopRecipient) ||
    (mode === "sandbox" && !validEmail(testRecipient ?? ""))
  )
    throw new Error(
      "Configuration des e-mails incomplète : expéditeur, clé Brevo, adresse boutique et destinataire de test en mode sandbox.",
    );
  return { mode, apiKey, sender, shopRecipient, testRecipient };
}
