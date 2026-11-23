import { siteOrigin } from "../config/environment.ts";
import type { VoucherTransaction } from "../db/vouchers.ts";
import { emailDeliveries } from "../db/schema.ts";
import type { StoredOrder } from "../../shared/domain/types.ts";
import type { EmailEvent } from "./types.ts";
import { renderOrderEmail } from "./templates.ts";
export async function enqueueOrderEmail(
  tx: VoucherTransaction,
  orderId: string,
  event: EmailEvent,
  order: StoredOrder,
) {
  await tx
    .insert(emailDeliveries)
    .values({
      orderId,
      operationKey: `order/${orderId}/${event}`,
      event,
      recipient: event === "accepted_shop" ? null : order.email,
      simulation: order.payment.mode === "simulation",
      content: renderOrderEmail(event, order, siteOrigin()),
    })
    .onConflictDoNothing({ target: emailDeliveries.operationKey });
}
