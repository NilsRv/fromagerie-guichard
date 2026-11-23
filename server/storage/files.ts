import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  rename,
  unlink,
} from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import path from "node:path";
import type { StoredOrder } from "../../shared/domain/types.ts";
import { createVoucherStore } from "../voucher-store.ts";
import { quoteDiscount } from "../discounts.ts";
import { validateCart, validateOrder } from "../validation.ts";
import { errorCode, errorKind } from "../errors.ts";
import {
  assertSameRequest,
  requestFingerprint,
  requestId,
  RequestError,
} from "./contracts.ts";
import type { OrderStore } from "./contracts.ts";

type FileOrder = StoredOrder & { requestFingerprint?: string };
export async function createFileStore(data: string): Promise<OrderStore> {
  const folder = path.join(data, "orders");
  await mkdir(folder, { recursive: true, mode: 0o700 });
  const vouchers = await createVoucherStore(data);
  async function list() {
    const files = (await readdir(folder)).filter((name) =>
      name.endsWith(".json"),
    );
    const orders = await Promise.all(
      files.map(
        async (name) =>
          JSON.parse(
            await readFile(path.join(folder, name), "utf8"),
          ) as FileOrder,
      ),
    );
    return orders.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async function purge() {
    for (const order of await list()) {
      if (new Date(order.createdAt).getTime() < Date.now() - 90 * 86400000)
        await unlink(path.join(folder, order.requestId + ".json"));
    }
  }
  await purge();
  const timer = setInterval(
    () =>
      purge().catch((error) =>
        console.error("Conservation demande:", errorKind(error)),
      ),
    86400000,
  );
  timer.unref();
  return {
    quote: async (code, items) => {
      const checked = validateCart(items);
      return checked.ok
        ? quoteDiscount(code, checked.items, await vouchers.balances())
        : checked;
    },
    submit: (body, now, beforeCreate) =>
      vouchers.transaction(async () => {
        const id = requestId(body);
        if (!id)
          throw new RequestError(
            400,
            "Veuillez réessayer depuis votre panier.",
          );
        const target = path.join(folder, id + ".json");
        const fingerprint = requestFingerprint(body);
        try {
          const existing: FileOrder = JSON.parse(
            await readFile(target, "utf8"),
          );
          // Older demo files have no request fingerprint; preserve their retry contract.
          if (existing.requestFingerprint)
            assertSameRequest(existing.requestFingerprint, fingerprint);
          return { order: existing, created: false };
        } catch (error) {
          if (errorCode(error) !== "ENOENT") throw error;
        }
        const checked = validateOrder(body, now, await vouchers.balances(id));
        if (!checked.ok) throw new RequestError(400, checked.message);
        beforeCreate();
        await vouchers.reserve(checked.value);
        const order: FileOrder = {
          ...checked.value,
          requestId: id,
          requestFingerprint: fingerprint,
          reference: "G-" + randomBytes(4).toString("hex").toUpperCase(),
          status: "À confirmer",
          createdAt: now.toISOString(),
        };
        try {
          await writeFile(target, JSON.stringify(order, null, 2), {
            flag: "wx",
            mode: 0o600,
          });
        } catch (error) {
          await vouchers.release(id);
          throw error;
        }
        return { order, created: true };
      }),
    list,
    update: (id, status) =>
      vouchers.transaction(async () => {
        const target = path.join(folder, id + ".json");
        let order: FileOrder;
        try {
          order = JSON.parse(await readFile(target, "utf8"));
        } catch (error) {
          if (errorCode(error) === "ENOENT") return false;
          throw error;
        }
        order.status = status;
        order.updatedAt = new Date().toISOString();
        const temp = target + "." + randomUUID() + ".tmp";
        try {
          await writeFile(temp, JSON.stringify(order, null, 2), {
            mode: 0o600,
          });
          await rename(temp, target);
        } finally {
          await unlink(temp).catch(() => {});
        }
        return true;
      }),
    closures: async () => [],
    setClosure: async () => {
      throw new RequestError(
        409,
        "La gestion des fermetures nécessite PostgreSQL.",
      );
    },
    close: async () => {
      clearInterval(timer);
    },
  };
}
