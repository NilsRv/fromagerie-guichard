import { bindDatabaseEnvironment } from "../db/environment.ts";
import { appEnvironment, checkoutMode } from "../config/environment.ts";
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { createDatabase } from "../db/client.ts";
import {
  orders,
  orderItems,
  vouchers,
  pickupClosures,
  voucherEntries,
  emailDeliveries,
  promotions,
  promotionUses,
} from "../db/schema.ts";
import { applyVoucherOperationInTransaction } from "../db/vouchers.ts";
import type { VoucherTransaction } from "../db/vouchers.ts";
import { enqueueOrderEmail } from "../email/enqueue.ts";
import { quoteDiscount } from "../discounts.ts";
import { ensureCatalog, readCatalog } from "../catalog/store.ts";
import { validateCart, validateOrder } from "../validation.ts";
import { parisTime, workPeriods } from "../../shared/domain/pickup.ts";
import type { OrderStatus, StoredOrder } from "../../shared/domain/types.ts";
import { isRecord } from "../../shared/domain/types.ts";
import {
  assertSameRequest,
  requestFingerprint,
  requestId,
  RequestError,
} from "./contracts.ts";
import type { OrderStore, PickupClosure } from "./contracts.ts";

export { voucherCodeHash } from "../benefits/codes.ts";
import { voucherCodeHash } from "../benefits/codes.ts";
import { discountContext } from "../benefits/discount-context.ts";
const statusToState = {
  "À confirmer": "awaiting_payment",
  Confirmée: "accepted",
  Prête: "ready",
  Retirée: "collected",
  Annulée: "cancelled",
} as const;
const stateToStatus: Record<typeof orders.$inferSelect.state, OrderStatus> = {
  awaiting_payment: "À confirmer",
  accepted: "Confirmée",
  preparing: "Confirmée",
  ready: "Prête",
  collected: "Retirée",
  cancelled: "Annulée",
  expired: "Annulée",
};
function slotPeriod(slot: string) {
  return slot === "Matin" ? ("morning" as const) : ("afternoon" as const);
}
function slotSnapshot(date: string, slot: string) {
  const period = workPeriods(date).find((p) => p.slot === slot);
  if (!period)
    throw new RequestError(400, "Choisissez un créneau de retrait proposé.");
  const noon = new Date(date + "T12:00:00Z");
  const localNoon = parisTime(noon).minutes;
  return {
    pickupStartsAt: new Date(
      noon.getTime() + (period.start - localNoon) * 60000,
    ),
    pickupEndsAt: new Date(noon.getTime() + (period.end - localNoon) * 60000),
  };
}
async function readOrder(
  tx: VoucherTransaction,
  row: typeof orders.$inferSelect,
  savedLines?: (typeof orderItems.$inferSelect)[],
): Promise<StoredOrder> {
  if (!row.payment || !row.billingAddress)
    throw new Error("Commande sans copie de paiement/facturation.");
  const lines =
    savedLines ??
    (await tx
      .select()
      .from(orderItems)
      .where(eq(orderItems.orderId, row.id))
      .orderBy(asc(orderItems.position)));
  return {
    requestId: row.requestId,
    reference: row.reference,
    name: row.customerName,
    email: row.email,
    phone: row.phone,
    date: row.pickupDate,
    slot: row.pickupPeriod === "morning" ? "Matin" : "Après-midi",
    note: row.note,
    billingAddress: {
      name: "",
      address: "",
      line2: "",
      postalCode: "",
      city: "",
      country: "",
      ...row.billingAddress,
    },
    payment: row.payment,
    consent: true,
    status: stateToStatus[row.state],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    items: lines.map((line) => ({
      id: line.productId,
      name: line.name,
      option: line.option,
      quantity: line.quantity,
      unitPrice: line.unitPriceCents / 100,
      customization: line.customization,
      ...(line.supplementToConfirm ? { supplementToConfirm: true } : {}),
    })),
  };
}
export async function createPostgresStore(
  url: string,
  connection = createDatabase(url),
): Promise<OrderStore> {
  const { db } = connection;
  try {
    await bindDatabaseEnvironment(db, appEnvironment());
    // Check tables AND latest required columns. Never silently fall back to files.
    await db
      .select({ payment: orders.payment, consent: orders.consent })
      .from(orders)
      .limit(0);
    await db.select().from(orderItems).limit(0);
    await db.select().from(vouchers).limit(0);
    await db.select().from(voucherEntries).limit(0);
    await db.select().from(pickupClosures).limit(0);
    await db.select().from(emailDeliveries).limit(0);
    await db.select().from(promotions).limit(0);
    await db.select().from(promotionUses).limit(0);
    await ensureCatalog(db);
  } catch (error) {
    await connection.close();
    throw error;
  }
  return {
    quote: (code, items, revision) =>
      db.transaction(async (tx) => {
        const catalog = await readCatalog(tx, true);
        if (revision !== undefined && revision !== catalog.revision)
          throw new RequestError(
            409,
            "Le catalogue a changé. Vérifiez votre sélection avant de continuer.",
          );
        const checked = validateCart(items, catalog);
        if (!checked.ok) return checked;
        const discounts = await discountContext(tx, code, new Date());
        const result = quoteDiscount(
          code,
          checked.items,
          discounts.balances,
          new Date(),
          catalog,
          discounts.offers,
        );
        return result;
      }),
    submit: (body, now, beforeCreate) =>
      db.transaction(async (tx) => {
        const id = requestId(body);
        if (!id)
          throw new RequestError(
            400,
            "Veuillez réessayer depuis votre panier.",
          );
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${"order/" + id}, 0))`,
        );
        const fingerprint = requestFingerprint(body);
        const [existing] = await tx
          .select()
          .from(orders)
          .where(eq(orders.requestId, id));
        if (existing) {
          assertSameRequest(existing.requestFingerprint, fingerprint);
          return { order: await readOrder(tx, existing), created: false };
        }
        if (checkoutMode() !== "simulation")
          throw new RequestError(
            503,
            "La prise de commande est momentanément indisponible.",
          );
        // Stable lock order: request, movement keys, voucher, slot. No network calls under locks.
        const reserveKey = `order/${id}/voucher/reserve`;
        const consumeKey = `order/${id}/voucher/consume`;
        for (const key of [reserveKey, consumeKey])
          await tx.execute(
            sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`,
          );
        const code = isRecord(body) ? body.discountCode : undefined;
        const catalog = await readCatalog(tx, true);
        if (
          isRecord(body) &&
          body.catalogRevision !== undefined &&
          body.catalogRevision !== catalog.revision
        )
          throw new RequestError(
            409,
            "Le catalogue a changé. Vérifiez les prix et disponibilités avant de confirmer votre commande.",
          );
        const discounts = await discountContext(tx, code, now, true);
        const checked = validateOrder(
          body,
          now,
          discounts.balances,
          catalog,
          discounts.offers,
        );
        if (!checked.ok) throw new RequestError(400, checked.message);
        const order = checked.value;
        const period = slotPeriod(order.slot);
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${"slot/" + order.date + "/" + period}, 0))`,
        );
        const [closed] = await tx
          .select()
          .from(pickupClosures)
          .where(
            and(
              eq(pickupClosures.date, order.date),
              eq(pickupClosures.period, period),
            ),
          );
        if (closed)
          throw new RequestError(
            409,
            "Ce créneau n’est plus disponible. Choisissez un autre moment.",
          );
        beforeCreate();
        const [row] = await tx
          .insert(orders)
          .values({
            requestId: id,
            requestFingerprint: fingerprint,
            reference: "G-" + randomBytes(8).toString("hex").toUpperCase(),
            // Financing is still simulated. This is not proof of a real card payment.
            state: "accepted",
            customerName: order.name,
            email: order.email,
            phone: order.phone,
            billingAddress: { ...order.billingAddress },
            pickupDate: order.date,
            pickupPeriod: period,
            ...slotSnapshot(order.date, order.slot),
            note: order.note,
            subtotalCents: Math.round(order.payment.subtotal * 100),
            discountCents: Math.round(order.payment.discount * 100),
            totalCents: Math.round(
              (order.payment.subtotal - order.payment.discount) * 100,
            ),
            payment: {
              ...order.payment,
              ...(order.payment.kind === "voucher" && order.payment.code
                ? { code: `•••• ${order.payment.code.slice(-4)}` }
                : {}),
            },
            consent: true,
            termsVersion: "demo-v1",
            createdAt: now,
            updatedAt: now,
          })
          .returning();
        await tx.insert(orderItems).values(
          order.items.map((item, position) => {
            if (item.unitPrice === undefined)
              throw new RequestError(
                400,
                "Le prix d’un article doit être confirmé par la boutique.",
              );
            return {
              orderId: row.id,
              position,
              productId: item.id,
              name: item.name,
              option: item.option,
              quantity: item.quantity,
              unitPriceCents: Math.round(item.unitPrice * 100),
              customization: item.customization ?? { extras: [], comment: "" },
              supplementToConfirm: item.supplementToConfirm ?? false,
            };
          }),
        );
        if (order.payment.creditApplied && order.payment.code) {
          const [voucher] = await tx
            .select()
            .from(vouchers)
            .where(eq(vouchers.codeHash, voucherCodeHash(order.payment.code)));
          if (!voucher)
            throw new RequestError(409, "Ce bon n’est plus disponible.");
          const movement = {
            voucherId: voucher.id,
            orderId: row.id,
            amountCents: Math.round(order.payment.creditApplied * 100),
          };
          await applyVoucherOperationInTransaction(tx, {
            ...movement,
            kind: "reserved",
            operationKey: reserveKey,
          });
          await applyVoucherOperationInTransaction(tx, {
            ...movement,
            kind: "consumed",
            operationKey: consumeKey,
          });
        }
        if (discounts.promotionId && order.payment.discount > 0) {
          await tx.insert(promotionUses).values({
            orderId: row.id,
            promotionId: discounts.promotionId,
            discountCents: Math.round(order.payment.discount * 100),
          });
        }
        const saved = await readOrder(tx, row);
        await enqueueOrderEmail(tx, row.id, "accepted_customer", saved);
        await enqueueOrderEmail(tx, row.id, "accepted_shop", saved);
        return { order: saved, created: true };
      }),
    list: () =>
      db.transaction(
        async (tx) => {
          const rows = await tx
            .select()
            .from(orders)
            .orderBy(desc(orders.createdAt));
          if (!rows.length) return [];
          const lines = await tx
            .select()
            .from(orderItems)
            .where(
              inArray(
                orderItems.orderId,
                rows.map((row) => row.id),
              ),
            )
            .orderBy(asc(orderItems.position));
          const grouped = new Map<string, (typeof orderItems.$inferSelect)[]>();
          for (const line of lines) {
            const group = grouped.get(line.orderId) ?? [];
            group.push(line);
            grouped.set(line.orderId, group);
          }
          return Promise.all(
            rows.map((row) => readOrder(tx, row, grouped.get(row.id) ?? [])),
          );
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      ),
    update: (id, status) =>
      db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(orders)
          .where(eq(orders.requestId, id))
          .for("update");
        if (!row) return false;
        const state = statusToState[status];
        const allowed: Record<string, string[]> = {
          awaiting_payment: ["cancelled"],
          accepted: ["ready", "cancelled"],
          preparing: ["ready", "cancelled"],
          ready: ["collected", "cancelled"],
          collected: [],
          cancelled: [],
          expired: [],
        };
        if (row.state !== state && !allowed[row.state].includes(state))
          throw new RequestError(
            409,
            "Ce changement d’état n’est pas possible.",
          );
        if (row.state === state) return true;
        const snapshot = await readOrder(tx, row);
        if (state === "ready")
          await enqueueOrderEmail(tx, row.id, "ready", snapshot);
        if (state === "cancelled")
          await enqueueOrderEmail(tx, row.id, "cancelled", snapshot);
        // Cancelling does not claim a refund or silently re-credit an already consumed voucher.
        await tx
          .update(orders)
          .set({ state, updatedAt: new Date() })
          .where(eq(orders.id, row.id));
        return true;
      }),
    closures: async () =>
      (await db.select().from(pickupClosures)).map((row) => ({
        date: row.date,
        period: row.period as PickupClosure["period"],
        reason: row.reason,
      })),
    setClosure: (closure, closed) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtextextended(${"slot/" + closure.date + "/" + closure.period}, 0))`,
        );
        if (closed)
          await tx
            .insert(pickupClosures)
            .values(closure)
            .onConflictDoUpdate({
              target: [pickupClosures.date, pickupClosures.period],
              set: { reason: closure.reason },
            });
        else
          await tx
            .delete(pickupClosures)
            .where(
              and(
                eq(pickupClosures.date, closure.date),
                eq(pickupClosures.period, closure.period),
              ),
            );
      }),
    close: connection.close,
  };
}
