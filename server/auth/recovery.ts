import { validEmail } from "../email/config.ts";
export type ResetMessage = {
  user: { email: string; name: string };
  url: string;
};
export function resetPasswordSender() {
  const key = process.env.BREVO_API_KEY;
  const sender = process.env.BREVO_SENDER_EMAIL;
  if (!key || !sender) return undefined;
  if (!validEmail(sender)) throw new Error("BREVO_SENDER_EMAIL est invalide.");
  return async ({ user, url }: ResetMessage) => {
    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": key },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({
        sender: { name: "Fromagerie Guichard", email: sender },
        to: [{ email: user.email, name: user.name }],
        subject: "Votre accès boutique — nouveau mot de passe",
        textContent: `Pour choisir un nouveau mot de passe, ouvrez ce lien dans les quinze prochaines minutes :\n\n${url}\n\nSi vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail. Votre double authentification reste active.`,
      }),
    });
    if (!response.ok)
      throw new Error("L’e-mail de récupération n’a pas pu être transmis.");
  };
}
