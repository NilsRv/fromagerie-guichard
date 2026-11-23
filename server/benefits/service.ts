import { createHash, randomBytes } from "node:crypto";
import { desc, eq, sql } from "drizzle-orm";
import type { createDatabase } from "../db/client.ts";
import {
  vouchers,
  voucherEntries,
  voucherDetails,
  promotions,
  promotionUses,
  benefitChanges,
  shortageCases,
  orders,
} from "../db/schema.ts";
import { isRecord } from "../../shared/domain/types.ts";
import { RequestError } from "../storage/contracts.ts";
import { voucherCodeHash } from "./codes.ts";
import { sealEmail, openEmail } from "../email/private-content.ts";

type Database = ReturnType<typeof createDatabase>["db"];
const fail = (message: string): never => {
  throw new RequestError(400, message);
};
const uuid = (value: unknown) =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : fail("Référence invalide.");
const text = (value: unknown, max: number) =>
  typeof value === "string" &&
  value.trim().length > 0 &&
  value.trim().length <= max
    ? value.trim()
    : fail("Complétez le libellé.");
const cents = (value: unknown, zero = false) =>
  typeof value === "number" &&
  Number.isFinite(value) &&
  value >= (zero ? 0 : 0.01) &&
  value <= 10000 &&
  Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
    ? Math.round(value * 100)
    : fail("Indiquez un montant valide, avec deux décimales maximum.");
const date = (value: unknown) => {
  const result = typeof value === "string" ? new Date(value) : new Date(NaN);
  if (!Number.isFinite(result.getTime()))
    return fail("Indiquez une date valide.");
  return result;
};
const fingerprint = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
export function createBenefitsService(db: Database) {
  return {
    async list() {
      return db.transaction(
        async (tx) => {
          const voucherRows = await tx
            .select({
              voucher: vouchers,
              details: voucherDetails,
              sourceReference: orders.reference,
            })
            .from(vouchers)
            .leftJoin(voucherDetails, eq(voucherDetails.voucherId, vouchers.id))
            .leftJoin(shortageCases, eq(shortageCases.voucherId, vouchers.id))
            .leftJoin(orders, eq(orders.id, shortageCases.orderId))
            .orderBy(desc(vouchers.issuedAt));
          const promos = await tx
            .select()
            .from(promotions)
            .orderBy(desc(promotions.createdAt));
          const uses = await tx
            .select({
              promotionId: promotionUses.promotionId,
              count: sql<number>`count(*)::int`,
            })
            .from(promotionUses)
            .groupBy(promotionUses.promotionId);
          return {
            vouchers: voucherRows.map(
              ({ voucher: v, details: d, sourceReference }) => ({
                id: v.id,
                label:
                  d?.label ??
                  (sourceReference
                    ? "Compensation produits manquants"
                    : "Bon d’achat"),
                code: d ? `•••• ${d.suffix}` : null,
                initial: v.initialCents / 100,
                balance: v.availableCents / 100,
                reserved: v.reservedCents / 100,
                state: v.state,
                issuedAt: v.issuedAt,
                expiresAt: v.expiresAt,
                sourceReference,
              }),
            ),
            promotions: promos.map((p) => ({
              ...p,
              codeHash: undefined,
              uses: uses.find((u) => u.promotionId === p.id)?.count ?? 0,
            })),
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
    },
    async history(rawId: string, kind: string) {
      const id = uuid(rawId);
      if (kind === "vouchers")
        return db
          .select({
            kind: voucherEntries.kind,
            amountCents: voucherEntries.amountCents,
            createdAt: voucherEntries.createdAt,
            reference: orders.reference,
          })
          .from(voucherEntries)
          .leftJoin(orders, eq(voucherEntries.orderId, orders.id))
          .where(eq(voucherEntries.voucherId, id))
          .orderBy(desc(voucherEntries.createdAt));
      if (kind === "promotions")
        return db
          .select({
            discountCents: promotionUses.discountCents,
            createdAt: promotionUses.createdAt,
            reference: orders.reference,
          })
          .from(promotionUses)
          .leftJoin(orders, eq(promotionUses.orderId, orders.id))
          .where(eq(promotionUses.promotionId, id))
          .orderBy(desc(promotionUses.createdAt));
      return fail("Type d’avantage invalide.");
    },
    async mutate(action: string, body: unknown, actor: string) {
      if (!isRecord(body)) return fail("Demande invalide.");
      const requestId = uuid(body.requestId);
      const hash = fingerprint({ action, body });
      return db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${"benefit/" + requestId}, 0))`,
        );
        const [previous] = await tx
          .select()
          .from(benefitChanges)
          .where(eq(benefitChanges.requestId, requestId));
        if (previous) {
          if (previous.fingerprint !== hash || previous.actor !== actor)
            throw new RequestError(
              409,
              "Cette tentative correspond à une autre modification.",
            );
          if (action === "issue") {
            const [d] = await tx
              .select()
              .from(voucherDetails)
              .where(eq(voucherDetails.voucherId, previous.entityId));
            return {
              id: previous.entityId,
              code: openEmail<string>(d.sealedCode),
            };
          }
          return { id: previous.entityId };
        }
        let entityId: string;
        if (action === "issue") {
          const label = text(body.label, 100),
            amount = cents(body.amount),
            expiresAt = date(body.expiresAt),
            now = new Date();
          if (expiresAt <= now)
            return fail("La validité doit se terminer dans le futur.");
          entityId = requestId;
          // A 128-bit secret is generated server-side, never chosen or logged by staff.
          const code = "BG-" + randomBytes(16).toString("hex").toUpperCase();
          const codeHash = voucherCodeHash(code);
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${"discount-code/" + codeHash}, 0))`,
          );
          const [collision] = await tx
            .select({ id: promotions.id })
            .from(promotions)
            .where(eq(promotions.codeHash, codeHash));
          if (collision)
            throw new RequestError(409, "Réessayez la création du bon.");
          await tx.insert(vouchers).values({
            id: entityId,
            codeHash,
            initialCents: amount,
            availableCents: amount,
            issuedAt: now,
            expiresAt,
          });
          await tx.insert(voucherDetails).values({
            voucherId: entityId,
            label,
            suffix: code.slice(-4),
            sealedCode: sealEmail(code),
            actor,
            fingerprint: hash,
          });
          await tx.insert(voucherEntries).values({
            voucherId: entityId,
            kind: "issued",
            amountCents: amount,
            operationKey: `admin/${entityId}/issued`,
          });
          await tx
            .insert(benefitChanges)
            .values({ requestId, entityId, action, fingerprint: hash, actor });
          return { id: entityId, code };
        } else if (action === "voucher-state") {
          entityId = uuid(body.id);
          if (body.state !== "active" && body.state !== "blocked")
            return fail("État du bon invalide.");
          const [v] = await tx
            .select()
            .from(vouchers)
            .where(eq(vouchers.id, entityId))
            .for("update");
          if (!v) return fail("Bon introuvable.");
          if (v.state !== body.expectedState)
            throw new RequestError(
              409,
              "Ce bon a été modifié. Actualisez la liste.",
            );
          if (v.reservedCents > 0)
            throw new RequestError(
              409,
              "Ce bon est utilisé dans un paiement en cours. Réessayez après sa finalisation.",
            );
          await tx
            .update(vouchers)
            .set({ state: body.state })
            .where(eq(vouchers.id, entityId));
        } else if (action === "promotion") {
          entityId = body.id === undefined ? requestId : uuid(body.id);
          const code = text(body.code, 40).toUpperCase();
          if (
            !/^[A-Z0-9][A-Z0-9_-]{2,39}$/.test(code) ||
            code.startsWith("BG-") ||
            code.startsWith("FG-") ||
            code.startsWith("BON")
          )
            return fail(
              "Utilisez 3 à 40 lettres, chiffres, tirets ou underscores. Les préfixes BG-, FG- et BON sont réservés aux bons.",
            );
          const codeHash = voucherCodeHash(code);
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${"discount-code/" + codeHash}, 0))`,
          );
          const [v] = await tx
            .select({ id: vouchers.id })
            .from(vouchers)
            .where(eq(vouchers.codeHash, codeHash));
          const [other] = await tx
            .select()
            .from(promotions)
            .where(eq(promotions.codeHash, codeHash));
          if (v || (other && other.id !== entityId))
            return fail("Ce code existe déjà.");
          const [existing] = await tx
            .select()
            .from(promotions)
            .where(eq(promotions.id, entityId))
            .for("update");
          if (body.id !== undefined && !existing)
            return fail("Promotion introuvable.");
          if (
            existing &&
            (body.revision !== existing.revision || code !== existing.code)
          )
            throw new RequestError(
              409,
              "Cette promotion a changé ou son code a été modifié. Actualisez la liste.",
            );
          const kind: "percent" | "fixed" =
            body.kind === "percent" || body.kind === "fixed"
              ? body.kind
              : fail("Type de réduction invalide.");
          const value =
            kind === "fixed"
              ? cents(body.value)
              : typeof body.value === "number" &&
                  Number.isInteger(body.value) &&
                  body.value > 0 &&
                  body.value <= 100
                ? body.value
                : fail("Indiquez un pourcentage entier de 1 à 100.");
          const startsAt = date(body.startsAt),
            expiresAt = date(body.expiresAt);
          if (expiresAt <= startsAt)
            return fail("La fin doit être postérieure au début.");
          const maxUses =
            body.maxUses === null
              ? null
              : typeof body.maxUses === "number" &&
                  Number.isSafeInteger(body.maxUses) &&
                  body.maxUses > 0 &&
                  body.maxUses <= 1000000
                ? body.maxUses
                : fail(
                    "Indiquez une limite entière positive ou laissez-la vide.",
                  );
          if (typeof body.enabled !== "boolean")
            return fail("Disponibilité invalide.");
          const values = {
            code,
            codeHash,
            label: text(body.label, 100),
            kind,
            value,
            minimumCents: cents(body.minimum, true),
            startsAt,
            expiresAt,
            maxUses,
            enabled: body.enabled,
            revision: (existing?.revision ?? 0) + 1,
          };
          if (existing)
            await tx
              .update(promotions)
              .set(values)
              .where(eq(promotions.id, entityId));
          else await tx.insert(promotions).values({ ...values, id: entityId });
        } else return fail("Action invalide.");
        await tx
          .insert(benefitChanges)
          .values({ requestId, entityId, action, fingerprint: hash, actor });
        return { id: entityId };
      });
    },
  };
}
