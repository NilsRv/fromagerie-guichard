import { siteOrigin } from "../config/environment.ts";
import { privateDataSecret } from "../private-data.ts";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import type { createDatabase } from "../db/client.ts";
import type { VoucherTransaction } from "../db/vouchers.ts";
import { applyVoucherOperationInTransaction } from "../db/vouchers.ts";
import {
  orders,
  orderItems,
  shortageCases,
  refunds,
  vouchers,
  voucherEntries,
  emailDeliveries,
  auditLog,
} from "../db/schema.ts";
import { RequestError, requestId } from "../storage/contracts.ts";
import { voucherCodeHash } from "../storage/postgres.ts";
import { isRecord } from "../../shared/domain/types.ts";
import type {
  ShortageView,
  MissingLine,
} from "../../shared/domain/shortages.ts";
import { shortageMoney as money } from "../../shared/domain/shortages.ts";
import {
  allocate,
  missingAmount,
  refundSplit,
  voucherExpiration,
} from "./amounts.ts";
import { renderNotice } from "../email/templates.ts";
import { sealEmail } from "../email/private-content.ts";
import type { EmailEvent } from "../email/types.ts";
type Database = ReturnType<typeof createDatabase>["db"];
type Case = typeof shortageCases.$inferSelect;
type Order = typeof orders.$inferSelect;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
const TOKEN_LIFETIME_MS = 7 * 24 * 60 * 60_000;
function secret(value: string) {
  const key = privateDataSecret();
  return createHmac("sha256", key)
    .update("fromagerie/shortage/v1/" + value)
    .digest("hex");
}
const token = (row: Pick<Case, "id" | "tokenVersion">) =>
  `${row.id}.${secret(`action/${row.id}/${row.tokenVersion}`)}`;
const voucherCode = (id: string) =>
  `FG-${secret(`voucher/${id}`).slice(0, 32).toUpperCase()}`;
function link(row: Case) {
  const url = new URL("/votre-choix", siteOrigin());
  url.hash = token(row);
  return url.href;
}
async function notify(
  tx: VoucherTransaction,
  row: Case,
  order: Order,
  event: EmailEvent,
  paragraphs: string[],
  version = "",
) {
  const demo = row.simulation ? "[DÉMO] " : "";
  const title =
    event === "shortage_choice"
      ? "produits indisponibles"
      : event === "shortage_voucher"
        ? "votre bon d’achat"
        : row.simulation
          ? "votre remboursement simulé"
          : "votre demande de remboursement";
  const content = renderNotice(
    `${demo}${title} · ${order.reference}`,
    title,
    [
      ...(row.simulation
        ? ["DÉMONSTRATION — aucun remboursement bancaire réel."]
        : []),
      `Commande ${order.reference}`,
      ...row.items.map(
        (item) =>
          `${item.quantity} × ${item.name} · ${item.option} : ${money(item.amountCents)}`,
      ),
      `Montant concerné : ${money(row.amountCents)}`,
      ...paragraphs,
      "Une question ? Appelez la boutique au 01 46 64 26 10.",
    ],
    event === "shortage_choice"
      ? { label: "Choisir ma solution", url: link(row) }
      : undefined,
  );
  await tx
    .insert(emailDeliveries)
    .values({
      orderId: order.id,
      operationKey: `shortage/${row.id}/${event}${version}`,
      event,
      recipient: order.email,
      simulation: row.simulation,
      content: { subject: "Notification privée", text: "", html: "" },
      sealedContent: sealEmail(content),
    })
    .onConflictDoNothing({ target: emailDeliveries.operationKey });
}
async function view(
  tx: VoucherTransaction,
  row: Case,
  order: Order,
  customer = false,
): Promise<ShortageView> {
  let voucher: ShortageView["voucher"];
  if (customer && row.voucherId) {
    const [saved] = await tx
      .select()
      .from(vouchers)
      .where(eq(vouchers.id, row.voucherId));
    if (saved)
      voucher = {
        code: voucherCode(row.id),
        amountCents: saved.initialCents,
        balanceCents: saved.availableCents,
        expiresAt: saved.expiresAt.toISOString(),
      };
  }
  return {
    id: row.id,
    reference: order.reference,
    items: row.items,
    amountCents: row.amountCents,
    reason: row.reason,
    state: row.state,
    choice: row.choice,
    simulation: row.simulation,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
    cardCents: row.cardCents,
    restoredCents: row.restoredCents,
    ...(voucher ? { voucher } : {}),
  };
}
export function createShortageService(db: Database) {
  async function lockedOrder(tx: VoucherTransaction, id: string) {
    const [row] = await tx
      .select()
      .from(orders)
      .where(eq(orders.requestId, id))
      .for("update");
    if (!row) throw new RequestError(404, "Commande introuvable.");
    return row;
  }
  return {
    list: (orderId: string) =>
      db.transaction(async (tx) => {
        const order = await lockedOrder(tx, orderId);
        const rows = await tx
          .select()
          .from(shortageCases)
          .where(eq(shortageCases.orderId, order.id))
          .orderBy(asc(shortageCases.createdAt));
        return Promise.all(rows.map((row) => view(tx, row, order)));
      }),
    report: (orderId: string, body: unknown, actor: string) =>
      db.transaction(async (tx) => {
        const id = requestId(body);
        if (
          !id ||
          !isRecord(body) ||
          !Array.isArray(body.items) ||
          !body.items.length ||
          body.items.length > 100 ||
          typeof body.reason !== "string" ||
          !body.reason.trim() ||
          body.reason.length > 500
        )
          throw new RequestError(
            400,
            "Indiquez les produits, les quantités et un motif (500 caractères maximum).",
          );
        const input = body.items
          .map((item) => {
            if (
              !isRecord(item) ||
              !Number.isSafeInteger(item.position) ||
              Number(item.position) < 0 ||
              !Number.isSafeInteger(item.quantity) ||
              Number(item.quantity) <= 0
            )
              throw new RequestError(400, "Quantité manquante invalide.");
            return {
              position: Number(item.position),
              quantity: Number(item.quantity),
            };
          })
          .sort((a, b) => a.position - b.position);
        if (new Set(input.map((item) => item.position)).size !== input.length)
          throw new RequestError(400, "Une ligne ne peut figurer qu’une fois.");
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${`shortage/request/${id}`},0))`,
        );
        const order = await lockedOrder(tx, orderId);
        const fingerprint = hash(
          JSON.stringify({ orderId, items: input, reason: body.reason.trim() }),
        );
        const [existing] = await tx
          .select()
          .from(shortageCases)
          .where(eq(shortageCases.requestId, id));
        if (existing) {
          if (existing.fingerprint !== fingerprint)
            throw new RequestError(
              409,
              "Cette demande a déjà été enregistrée avec un autre contenu.",
            );
          return {
            ...(await view(tx, existing, order)),
            url: existing.choice ? undefined : link(existing),
          };
        }
        if (
          !["accepted", "preparing", "ready", "collected"].includes(order.state)
        )
          throw new RequestError(
            409,
            "Cette commande ne peut pas faire l’objet d’un manque.",
          );
        const lines = await tx
          .select()
          .from(orderItems)
          .where(eq(orderItems.orderId, order.id))
          .orderBy(asc(orderItems.position));
        const cases = await tx
          .select()
          .from(shortageCases)
          .where(eq(shortageCases.orderId, order.id));
        const gross = lines.map((line) => line.quantity * line.unitPriceCents);
        if (gross.reduce((a, b) => a + b, 0) !== order.subtotalCents)
          throw new RequestError(
            409,
            "Les montants de cette commande nécessitent une vérification.",
          );
        const discounts = allocate(order.discountCents, gross);
        const items: MissingLine[] = input.map((item) => {
          const index = lines.findIndex(
              (line) => line.position === item.position,
            ),
            line = lines[index];
          if (!line)
            throw new RequestError(400, "Produit absent de la commande.");
          const previous = cases
            .flatMap((c) => c.items)
            .filter((i) => i.position === item.position)
            .reduce((sum, i) => sum + i.quantity, 0);
          if (previous + item.quantity > line.quantity)
            throw new RequestError(
              409,
              "Une quantité a déjà été signalée pour ce produit. Actualisez la commande.",
            );
          return {
            ...item,
            name: line.name,
            option: line.option,
            amountCents: missingAmount(
              gross[index] - discounts[index],
              line.quantity,
              previous,
              item.quantity,
            ),
          };
        });
        const amountCents = items.reduce(
          (sum, item) => sum + item.amountCents,
          0,
        );
        if (amountCents <= 0)
          throw new RequestError(
            400,
            "Ces produits n’ont pas de montant à compenser.",
          );
        const caseId = randomUUID(),
          tokenVersion = 1;
        const [row] = await tx
          .insert(shortageCases)
          .values({
            id: caseId,
            orderId: order.id,
            requestId: id,
            fingerprint,
            items,
            amountCents,
            reason: body.reason.trim(),
            simulation: order.payment?.mode === "simulation",
            tokenHash: hash(token({ id: caseId, tokenVersion })),
            expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
          })
          .returning();
        await tx
          .insert(auditLog)
          .values({ actor, action: "shortage_reported", shortageId: row.id });
        await notify(
          tx,
          row,
          order,
          "shortage_choice",
          [
            row.reason,
            "Choisissez un bon d’achat ou un remboursement grâce à ce lien personnel, valable sept jours :",
            link(row),
          ],
          "/1",
        );
        return { ...(await view(tx, row, order)), url: link(row) };
      }),
    renew: (orderId: string, caseId: string, actor: string) =>
      db.transaction(async (tx) => {
        const order = await lockedOrder(tx, orderId);
        const [row] = await tx
          .select()
          .from(shortageCases)
          .where(
            and(
              eq(shortageCases.id, caseId),
              eq(shortageCases.orderId, order.id),
            ),
          )
          .for("update");
        if (!row || row.choice)
          throw new RequestError(409, "Ce dossier n’attend plus de choix.");
        const next = {
          ...row,
          tokenVersion: row.tokenVersion + 1,
          expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
        };
        await tx
          .update(shortageCases)
          .set({
            tokenVersion: next.tokenVersion,
            tokenHash: hash(token(next)),
            expiresAt: next.expiresAt,
          })
          .where(eq(shortageCases.id, row.id));
        await tx.insert(auditLog).values({
          actor,
          action: "shortage_link_renewed",
          shortageId: row.id,
        });
        await notify(
          tx,
          next,
          order,
          "shortage_choice",
          [
            row.reason,
            "Votre nouveau lien de choix, valable sept jours :",
            link(next),
          ],
          `/${next.tokenVersion}`,
        );
        return { url: link(next) };
      }),
    access: (raw: unknown, decision?: unknown) =>
      db.transaction(async (tx) => {
        if (
          typeof raw !== "string" ||
          !/^[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(raw)
        )
          throw new RequestError(
            404,
            "Ce lien n’est pas disponible. Contactez la boutique.",
          );
        const [found] = await tx
          .select()
          .from(shortageCases)
          .where(eq(shortageCases.tokenHash, hash(raw)));
        if (!found)
          throw new RequestError(
            404,
            "Ce lien n’est pas disponible. Contactez la boutique.",
          );
        // Same lock order as reporting: order, then case, then voucher.
        const [order] = await tx
          .select()
          .from(orders)
          .where(eq(orders.id, found.orderId))
          .for("update");
        const [row] = await tx
          .select()
          .from(shortageCases)
          .where(
            and(
              eq(shortageCases.id, found.id),
              eq(shortageCases.tokenHash, hash(raw)),
            ),
          )
          .for("update");
        if (!row || row.expiresAt < new Date())
          throw new RequestError(
            410,
            "Ce lien a expiré. Contactez la boutique pour en recevoir un nouveau.",
          );
        if (decision === undefined) return view(tx, row, order, true);
        if (
          !isRecord(decision) ||
          !["voucher", "refund"].includes(String(decision.choice)) ||
          decision.consent !== true
        )
          throw new RequestError(
            400,
            "Choisissez une solution et confirmez votre choix.",
          );
        const choice = decision.choice as "voucher" | "refund";
        if (row.choice) {
          if (row.choice !== choice)
            throw new RequestError(
              409,
              "Votre choix a déjà été confirmé. Contactez la boutique pour le modifier.",
            );
          return view(tx, row, order, true);
        }
        if (
          !["accepted", "preparing", "ready", "collected"].includes(order.state)
        )
          throw new RequestError(
            409,
            "La situation de la commande a changé. Contactez la boutique.",
          );
        let next: Case;
        if (choice === "voucher") {
          const code = voucherCode(row.id),
            issuedAt = new Date(),
            expiresAt = voucherExpiration(issuedAt);
          const [voucher] = await tx
            .insert(vouchers)
            .values({
              codeHash: voucherCodeHash(code),
              initialCents: row.amountCents,
              availableCents: row.amountCents,
              issuedAt,
              expiresAt,
            })
            .returning();
          await tx.insert(voucherEntries).values({
            voucherId: voucher.id,
            orderId: order.id,
            operationKey: `shortage/${row.id}/issued`,
            kind: "issued",
            amountCents: row.amountCents,
          });
          [next] = await tx
            .update(shortageCases)
            .set({
              choice,
              state: "resolved",
              voucherId: voucher.id,
              decidedAt: issuedAt,
            })
            .where(eq(shortageCases.id, row.id))
            .returning();
          await notify(tx, next, order, "shortage_voucher", [
            `Votre bon : ${code}`,
            `Valeur : ${money(row.amountCents)}. Valable jusqu’au ${expiresAt.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" })}, utilisable en plusieurs achats.`,
          ]);
        } else {
          const previous = await tx
            .select()
            .from(refunds)
            .where(eq(refunds.orderId, order.id));
          const previousRefund = previous.reduce(
            (sum, r) => sum + r.amountCents,
            0,
          );
          const fundedByVoucher = Math.round(
            (order.payment?.creditApplied ?? 0) * 100,
          );
          const { restoredCents, cardCents } = refundSplit(
            order.totalCents,
            fundedByVoucher,
            previousRefund,
            row.amountCents,
          );
          let needsReview = false;
          if (restoredCents) {
            const consumed = await tx
              .select()
              .from(voucherEntries)
              .where(
                and(
                  eq(voucherEntries.orderId, order.id),
                  eq(voucherEntries.kind, "consumed"),
                ),
              );
            if (consumed.length !== 1)
              throw new RequestError(
                409,
                "Le financement de cette commande nécessite une vérification par la boutique.",
              );
            const [original] = await tx
              .select()
              .from(vouchers)
              .where(eq(vouchers.id, consumed[0].voucherId))
              .for("update");
            needsReview =
              original.state !== "active" || original.expiresAt <= new Date();
            if (!needsReview && row.simulation)
              await applyVoucherOperationInTransaction(tx, {
                voucherId: original.id,
                orderId: order.id,
                operationKey: `shortage/${row.id}/restored`,
                kind: "restored",
                amountCents: restoredCents,
              });
          }
          const state = needsReview
            ? "needs_review"
            : row.simulation
              ? "resolved"
              : "refund_pending";
          await tx.insert(refunds).values({
            orderId: order.id,
            shortageId: row.id,
            amountCents: row.amountCents,
            cardCents,
            voucherCents: restoredCents,
            state: needsReview
              ? "needs_review"
              : row.simulation
                ? "simulated"
                : "pending",
          });
          [next] = await tx
            .update(shortageCases)
            .set({
              choice,
              state,
              cardCents,
              restoredCents,
              decidedAt: new Date(),
            })
            .where(eq(shortageCases.id, row.id))
            .returning();
          await notify(tx, next, order, "shortage_refund", [
            needsReview
              ? "La boutique doit vérifier votre bon d’origine avant de finaliser le traitement."
              : row.simulation
                ? "Votre choix a été enregistré en démonstration. Aucun remboursement carte réel n’a été effectué."
                : "Votre demande de remboursement est enregistrée. Vous serez informé après confirmation du prestataire.",
            `Part carte : ${money(cardCents)}. Part bon d’origine : ${money(restoredCents)}.`,
          ]);
        }
        await tx.insert(auditLog).values({
          actor: "customer",
          action: `shortage_choice_${choice}`,
          shortageId: row.id,
        });
        return view(tx, next, order, true);
      }),
  };
}
