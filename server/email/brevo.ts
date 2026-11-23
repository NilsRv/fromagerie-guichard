import type { BrevoMessage } from "./types.ts";
export class SendError extends Error {
  constructor(
    public readonly code: string,
    public readonly retryable: boolean,
    public readonly uncertain: boolean,
  ) {
    super(code);
  }
}
export async function sendBrevo(
  message: BrevoMessage,
  apiKey: string,
  transport: typeof fetch = fetch,
) {
  let response: Response;
  try {
    response = await transport("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "Content-Type": "application/json", "api-key": apiKey },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new SendError("provider_connection_uncertain", true, true);
  }
  let result: { messageId?: string; code?: string; message?: string };
  try {
    result = await response.json();
  } catch {
    throw new SendError("provider_response_uncertain", true, true);
  }
  if (response.ok && typeof result.messageId === "string")
    return result.messageId;
  if (
    result.code === "duplicate_parameter" &&
    /idempotenc/i.test(result.message ?? "")
  )
    return null;
  if (response.status === 429)
    throw new SendError("provider_rate_limited", true, false);
  if (response.status >= 500 || response.ok)
    throw new SendError("provider_response_uncertain", true, true);
  throw new SendError(`provider_rejected_${response.status}`, false, false);
}
