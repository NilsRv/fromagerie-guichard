import { useEffect, useState } from "react";
import type { FormEvent } from "react";

type ShopSession = {
  mode: "account" | "demo-key";
  authenticated: boolean;
  user?: { name: string; email: string };
  setupRequired?: boolean;
  recoveryEnabled?: boolean;
};
export async function getShopSession(): Promise<ShopSession> {
  const response = await fetch("/api/admin/session", {
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok)
    throw new Error("L’espace boutique est momentanément indisponible.");
  return response.json();
}
export async function authRequest(
  path: string,
  body: Record<string, unknown> = {},
) {
  let response: Response;
  try {
    response = await fetch(`/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Error("Connexion interrompue. Réessayez dans un instant.");
  }
  const result = await response.json();
  if (!response.ok) {
    const messages: Record<string, string> = {
      INVALID_EMAIL_OR_PASSWORD: "L’e-mail ou le mot de passe est incorrect.",
      INVALID_PASSWORD: "Le mot de passe est incorrect.",
      INVALID_CODE:
        "Ce code n’est pas valide. Utilisez le dernier code de votre application.",
      INVALID_BACKUP_CODE:
        "Ce code de secours n’est pas valide ou a déjà été utilisé.",
      ACCOUNT_TEMPORARILY_LOCKED:
        "Trop de tentatives. Réessayez dans quinze minutes.",
    };
    throw new Error(
      response.status === 429
        ? "Trop de tentatives. Patientez avant de réessayer."
        : (messages[result.code] ??
            "La vérification a échoué. Vérifiez les informations saisies et réessayez."),
    );
  }
  return result;
}
export function AdminAccess({
  onAuthenticated,
}: {
  onAuthenticated: () => Promise<boolean>;
}) {
  const [resetToken] = useState(
    () => new URL(window.location.href).searchParams.get("token") ?? "",
  );
  const [recoveryEnabled, setRecoveryEnabled] = useState(false);
  const [info, setInfo] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [step, setStep] = useState<
    | "open"
    | "forgot"
    | "reset"
    | "loading"
    | "login"
    | "setup"
    | "verify-setup"
    | "totp"
    | "backup"
    | "save-backup"
  >("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [qr, setQr] = useState("");
  const [secret, setSecret] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function refresh() {
    const session = await getShopSession();
    if (session.authenticated) {
      if (!(await onAuthenticated())) setStep("open");
    } else setStep(session.setupRequired ? "setup" : "login");
  }
  useEffect(() => {
    if (resetToken) {
      window.history.replaceState(null, "", window.location.pathname);
      setStep("reset");
      return;
    }
    if (new URL(window.location.href).searchParams.get("error")) {
      setError(
        "Ce lien de récupération est expiré ou invalide. Demandez un nouveau lien.",
      );
      window.history.replaceState(null, "", window.location.pathname);
    }
    let active = true;
    getShopSession()
      .then(async (session) => {
        if (!active) return;
        setRecoveryEnabled(Boolean(session.recoveryEnabled));
        if (session.authenticated) {
          if (!(await onAuthenticated())) setStep("open");
        } else setStep(session.setupRequired ? "setup" : "login");
      })
      .catch(() => {
        if (active) {
          setStep("login");
          setError("Impossible de vérifier votre session. Réessayez.");
        }
      });
    return () => {
      active = false;
    };
  }, []);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget as HTMLFormElement;
    const invalid = Array.from(
      form.querySelectorAll<HTMLInputElement>("input"),
    ).find((input) => !input.validity.valid);
    if (invalid) {
      const message =
        invalid.type === "email"
          ? "Indiquez une adresse e-mail valide."
          : invalid.id === "shop-code"
            ? "Indiquez un code de vérification valide."
            : step === "reset"
              ? "Choisissez et confirmez un mot de passe de 12 à 128 caractères."
              : "Indiquez votre mot de passe.";
      setError(message);
      invalid.focus();
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (step === "open") {
        await refresh();
      } else if (step === "forgot") {
        await authRequest("request-password-reset", {
          email: email.trim(),
          redirectTo: window.location.origin + "/gestion",
        });
        setInfo(
          "Si cet e-mail correspond à un compte boutique, un lien de récupération vient de vous être envoyé.",
        );
        setStep("login");
      } else if (step === "reset") {
        if (password !== confirmPassword)
          throw new Error("Les mots de passe ne correspondent pas.");
        await authRequest("reset-password", {
          token: resetToken,
          newPassword: password,
        });
        setPassword("");
        setConfirmPassword("");
        setInfo(
          "Votre mot de passe a été modifié. Connectez-vous avec votre application d’authentification.",
        );
        setStep("login");
      } else if (step === "login") {
        const result = await authRequest("sign-in/email", {
          email: email.trim(),
          password,
          rememberMe: false,
        });
        setPassword("");
        if (result.twoFactorRedirect) setStep("totp");
        else await refresh();
      } else if (step === "setup") {
        const result = await authRequest("two-factor/enable", { password });
        setPassword("");
        const QRCode = await import("qrcode");
        setQr(
          await QRCode.toDataURL(result.totpURI, {
            width: 220,
            margin: 2,
            color: { dark: "#513a31", light: "#f3f2e9" },
          }),
        );
        setSecret(new URL(result.totpURI).searchParams.get("secret") ?? "");
        setBackupCodes(result.backupCodes);
        setStep("verify-setup");
      } else if (step === "totp" || step === "verify-setup") {
        await authRequest("two-factor/verify-totp", { code });
        setCode("");
        if (step === "verify-setup") {
          setQr("");
          setSecret("");
          setStep("save-backup");
        } else await refresh();
      } else if (step === "backup") {
        await authRequest("two-factor/verify-backup-code", { code });
        setCode("");
        await refresh();
      } else if (step === "save-backup" && saved) {
        setBackupCodes([]);
        await refresh();
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Connexion impossible. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (step === "loading")
    return <p role="status">Vérification de votre session…</p>;
  return (
    <form
      className="admin-login admin-account-login"
      onSubmit={submit}
      noValidate
      aria-busy={busy}
    >
      {info && <p role="status">{info}</p>}
      {(step === "forgot" || step === "reset") && (
        <h2>
          {step === "forgot" ? "retrouver votre accès" : "nouveau mot de passe"}
        </h2>
      )}
      {step !== "forgot" && step !== "reset" && (
        <h2>
          {step === "open"
            ? "votre accès boutique"
            : step === "login"
              ? "se connecter"
              : step === "setup" || step === "verify-setup"
                ? "sécuriser votre accès"
                : step === "save-backup"
                  ? "vos codes de secours"
                  : "vérifier votre identité"}
        </h2>
      )}
      {step === "forgot" && (
        <>
          <label htmlFor="recovery-email">e-mail du compte boutique</label>
          <input
            id="recovery-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </>
      )}
      {step === "reset" && (
        <>
          <label htmlFor="new-password">nouveau mot de passe</label>
          <input
            id="new-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          <label htmlFor="confirm-password">confirmer le mot de passe</label>
          <input
            id="confirm-password"
            type="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={128}
            required
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </>
      )}
      {step === "login" && (
        <>
          <label htmlFor="shop-email">e-mail</label>
          <input
            id="shop-email"
            type="email"
            autoComplete="username"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="nom@exemple.com"
          />
          <label htmlFor="shop-password">mot de passe</label>
          <input
            id="shop-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </>
      )}
      {step === "setup" && (
        <>
          <p>
            Associez votre application d’authentification pour protéger l’accès
            aux commandes.
          </p>
          <label htmlFor="setup-password">votre mot de passe</label>
          <input
            id="setup-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </>
      )}
      {step === "verify-setup" && (
        <>
          <p>
            Scannez ce QR code dans votre application, puis indiquez le code à
            six chiffres.
          </p>
          <img
            className="admin-auth-qr"
            src={qr}
            alt="QR code de configuration de l’authentification"
            width="220"
            height="220"
          />
          <details>
            <summary>Saisir la clé manuellement</summary>
            <code className="admin-auth-secret">{secret}</code>
          </details>
        </>
      )}
      {["totp", "verify-setup", "backup"].includes(step) && (
        <>
          <label htmlFor="shop-code">
            {step === "backup"
              ? "code de secours"
              : "code de votre application"}
          </label>
          <input
            id="shop-code"
            autoComplete="one-time-code"
            inputMode={step === "backup" ? "text" : "numeric"}
            pattern={step === "backup" ? undefined : "[0-9]{6}"}
            maxLength={step === "backup" ? 32 : 6}
            required
            value={code}
            onChange={(event) =>
              setCode(
                step === "backup"
                  ? event.target.value
                  : event.target.value.replace(/\D/g, ""),
              )
            }
          />
        </>
      )}
      {step === "save-backup" && (
        <>
          <p>
            Conservez ces codes en lieu sûr. Chacun permet une seule connexion
            si votre application n’est plus accessible.
          </p>
          <ul className="admin-backup-codes">
            {backupCodes.map((value) => (
              <li key={value}>
                <code>{value}</code>
              </li>
            ))}
          </ul>
          <label className="admin-auth-confirm">
            <input
              type="checkbox"
              checked={saved}
              onChange={(event) => setSaved(event.target.checked)}
              required
            />
            J’ai conservé mes codes de secours
          </label>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="button"
        disabled={busy || (step === "save-backup" && !saved)}
      >
        {busy
          ? "Vérification…"
          : step === "forgot"
            ? "Recevoir le lien"
            : step === "reset"
              ? "Enregistrer mon mot de passe"
              : step === "login"
                ? "Se connecter"
                : step === "setup"
                  ? "Configurer mon application"
                  : step === "save-backup" || step === "open"
                    ? "Ouvrir la boutique"
                    : "Vérifier le code"}
      </button>
      {step === "login" && recoveryEnabled && (
        <button
          className="text-link"
          type="button"
          disabled={busy}
          onClick={() => {
            setError("");
            setInfo("");
            setStep("forgot");
          }}
        >
          Mot de passe oublié
        </button>
      )}
      {(step === "totp" || step === "backup") && (
        <button
          className="text-link"
          type="button"
          disabled={busy}
          onClick={() => {
            setCode("");
            setError("");
            setStep(step === "totp" ? "backup" : "totp");
          }}
        >
          {step === "totp"
            ? "Utiliser un code de secours"
            : "Utiliser mon application"}
        </button>
      )}
      {step !== "login" && step !== "save-backup" && (
        <button
          className="text-link"
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await authRequest("sign-out");
              setStep("login");
              setCode("");
              setPassword("");
              setQr("");
              setSecret("");
              setBackupCodes([]);
            } catch {
              setError("Impossible de fermer la session. Réessayez.");
            } finally {
              setBusy(false);
            }
          }}
        >
          Revenir à la connexion
        </button>
      )}
    </form>
  );
}
