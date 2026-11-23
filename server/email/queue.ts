import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, lte, or, sql } from "drizzle-orm";
import type { createDatabase } from "../db/client.ts";
import { emailDeliveries, orders } from "../db/schema.ts";
import { SendError, sendBrevo } from "./brevo.ts";
import type { DeliveryConfig } from "./config.ts";
import { openEmail, sealEmail } from "./private-content.ts";
import type { EmailContent, BrevoMessage } from "./types.ts";

type Database = ReturnType<typeof createDatabase>["db"];
// Conservative boundary below both historical 15-minute and current 30-minute Brevo TTLs.
export const SAFE_RETRY_WINDOW_MS = 10 * 60_000;
export function createEmailQueue(
  db: Database,
  config?: DeliveryConfig,
  send = sendBrevo,
) {
  async function finish(
    id: string,
    leaseToken: string,
    values: Partial<typeof emailDeliveries.$inferInsert>,
  ) {
    await db
      .update(emailDeliveries)
      .set({
        ...values,
        leaseToken: null,
        leaseUntil: null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(emailDeliveries.id, id),
          eq(emailDeliveries.leaseToken, leaseToken),
        ),
      );
  }
  return {
    async runOnce() {
      if (!config) return false;
      const now = new Date();
      const leaseToken = randomUUID();
      const job = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(emailDeliveries)
          .where(
            and(
              or(
                and(
                  eq(emailDeliveries.state, "queued"),
                  lte(emailDeliveries.availableAt, now),
                ),
                and(
                  eq(emailDeliveries.state, "processing"),
                  lte(emailDeliveries.leaseUntil, now),
                ),
              ),
              // Customer confirmation must be handled before ready/cancellation notices.
              sql`(${emailDeliveries.event} IN ('accepted_customer', 'accepted_shop') OR NOT EXISTS (SELECT 1 FROM email_deliveries prior WHERE prior.order_id = ${emailDeliveries.orderId} AND prior.event = 'accepted_customer' AND prior.state NOT IN ('submitted', 'skipped')))`,
            ),
          )
          .orderBy(asc(emailDeliveries.createdAt), asc(emailDeliveries.id))
          .limit(1)
          .for("update", { skipLocked: true });
        if (!row) return undefined;
        if (config.mode === "live" && row.simulation) {
          await tx
            .update(emailDeliveries)
            .set({
              state: "skipped",
              lastError: "simulation_blocked_in_live_mode",
              leaseToken: null,
              leaseUntil: null,
              updatedAt: now,
            })
            .where(eq(emailDeliveries.id, row.id));
          return { skipped: true as const };
        }
        if (
          row.firstAttemptAt &&
          now.getTime() - row.firstAttemptAt.getTime() >= SAFE_RETRY_WINDOW_MS
        ) {
          await tx
            .update(emailDeliveries)
            .set({
              state:
                row.uncertain || row.state === "processing"
                  ? "unknown"
                  : "failed",
              lastError: "deduplication_window_expired",
              leaseToken: null,
              leaseUntil: null,
              updatedAt: now,
            })
            .where(eq(emailDeliveries.id, row.id));
          return { skipped: true as const };
        }
        const frozen = row.sealedRequest
          ? openEmail<BrevoMessage>(row.sealedRequest)
          : row.request;
        // Never leak a previously frozen live recipient when switching to sandbox.
        if (
          config.mode === "sandbox" &&
          frozen &&
          frozen.to.some(
            (recipient) => recipient.email !== config.testRecipient,
          )
        ) {
          await tx
            .update(emailDeliveries)
            .set({
              state: row.uncertain ? "unknown" : "failed",
              lastError: "sandbox_destination_mismatch",
              leaseToken: null,
              leaseUntil: null,
              updatedAt: now,
            })
            .where(eq(emailDeliveries.id, row.id));
          return { skipped: true as const };
        }
        const content = row.sealedContent
          ? openEmail<EmailContent>(row.sealedContent)
          : row.content;
        const request: BrevoMessage = frozen ?? {
          sender: { email: config.sender, name: "Fromagerie Guichard" },
          to: [
            {
              email:
                config.mode === "sandbox"
                  ? config.testRecipient!
                  : (row.recipient ?? config.shopRecipient),
            },
          ],
          subject: content.subject,
          textContent: content.text,
          htmlContent: content.html,
          headers: { IdempotencyKey: row.providerKey },
        };
        const [claimed] = await tx
          .update(emailDeliveries)
          .set({
            state: "processing",
            uncertain: true,
            attempts: row.attempts + 1,
            request: row.sealedContent ? null : request,
            sealedRequest: row.sealedContent ? sealEmail(request) : null,
            firstAttemptAt: row.firstAttemptAt ?? now,
            leaseToken,
            leaseUntil: new Date(now.getTime() + 60_000),
            updatedAt: now,
          })
          .where(eq(emailDeliveries.id, row.id))
          .returning();
        return {
          skipped: false as const,
          row: claimed,
          request,
          priorUncertain: row.uncertain,
        };
      });
      if (!job) return false;
      if (job.skipped) return true;
      const { row, request } = job;
      try {
        const messageId = await send(request, config.apiKey);
        await finish(row.id, leaseToken, {
          state: "submitted",
          uncertain: false,
          providerMessageId: messageId,
          lastError: null,
        });
      } catch (error) {
        // A database failure after provider acceptance leaves the lease for recovery with the same key.
        if (!(error instanceof SendError)) throw error;
        const delay = Math.min(30_000 * 2 ** (row.attempts - 1), 240_000);
        const exhausted =
          row.attempts >= 5 ||
          Date.now() + delay - row.firstAttemptAt!.getTime() >=
            SAFE_RETRY_WINDOW_MS;
        const retry = error.retryable && !exhausted;
        const uncertain = job.priorUncertain || error.uncertain;
        await finish(row.id, leaseToken, {
          state: retry ? "queued" : uncertain ? "unknown" : "failed",
          uncertain,
          availableAt: new Date(Date.now() + delay),
          lastError: error.code,
        });
      }
      return true;
    },
    async list() {
      const items = await db
        .select({
          id: emailDeliveries.id,
          reference: orders.reference,
          event: emailDeliveries.event,
          state: emailDeliveries.state,
          attempts: emailDeliveries.attempts,
          recipient: emailDeliveries.recipient,
          simulation: emailDeliveries.simulation,
          createdAt: emailDeliveries.createdAt,
          updatedAt: emailDeliveries.updatedAt,
          lastError: emailDeliveries.lastError,
          providerMessageId: emailDeliveries.providerMessageId,
        })
        .from(emailDeliveries)
        .innerJoin(orders, eq(orders.id, emailDeliveries.orderId))
        .orderBy(desc(emailDeliveries.createdAt), desc(emailDeliveries.id))
        .limit(100);
      const counts = await db
        .select({
          state: emailDeliveries.state,
          count: sql<number>`count(*)::int`,
        })
        .from(emailDeliveries)
        .groupBy(emailDeliveries.state);
      return {
        mode: config?.mode ?? "disabled",
        counts: Object.fromEntries(counts.map((row) => [row.state, row.count])),
        items,
      };
    },
    async retry(id: string) {
      // Only definitively rejected messages may receive a new provider key.
      const rows = await db
        .update(emailDeliveries)
        .set({
          state: "queued",
          uncertain: false,
          attempts: 0,
          availableAt: new Date(),
          request: null,
          sealedRequest: null,
          firstAttemptAt: null,
          providerKey: randomUUID(),
          lastError: null,
          updatedAt: new Date(),
        })
        .where(
          and(eq(emailDeliveries.id, id), eq(emailDeliveries.state, "failed")),
        )
        .returning({ id: emailDeliveries.id });
      return rows.length > 0;
    },
  };
}
export function startEmailProcessor(
  queue: ReturnType<typeof createEmailQueue>,
) {
  let stopped = false;
  let active: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  async function drain() {
    try {
      for (
        let count = 0;
        !stopped && count < 20 && (await queue.runOnce());
        count++
      ) {
        /* bounded, sequential */
      }
    } catch {
      console.error(
        "Traitement e-mail interrompu ; reprise depuis la file persistante.",
      );
    }
  }
  function tick() {
    if (stopped) return;
    active = drain().finally(() => {
      active = undefined;
      if (!stopped) {
        timer = setTimeout(tick, 15_000);
        timer.unref();
      }
    });
  }
  tick();
  return {
    async stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      await active;
    },
  };
}
