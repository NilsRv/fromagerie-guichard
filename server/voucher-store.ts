import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  rename,
  unlink,
} from "node:fs/promises";
import path from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { voucherBalances } from "./discounts.ts";
import type { ValidatedOrder, VoucherUse } from "../shared/domain/types.ts";
import { errorCode } from "./errors.ts";

export async function createVoucherStore(data: string) {
  const folder = path.join(data, "voucher-uses");
  await mkdir(folder, { recursive: true, mode: 0o700 });
  let tail: Promise<unknown> = Promise.resolve();
  return {
    async balances(exceptRequestId?: unknown) {
      const files = (await readdir(folder)).filter((name) =>
        name.endsWith(".json"),
      );
      const uses = await Promise.all(
        files.map((name) =>
          readFile(path.join(folder, name), "utf8").then(
            (text) => JSON.parse(text) as VoucherUse,
          ),
        ),
      );
      return voucherBalances(uses, exceptRequestId);
    },
    async reserve(order: ValidatedOrder) {
      if (!order.payment.creditApplied) return;
      const file = path.join(folder, `${order.requestId}.json`);
      const { payment, ...identity } = order;
      const fingerprint = createHash("sha256")
        .update(JSON.stringify({ ...identity, code: payment.code }))
        .digest("hex");
      let existing: VoucherUse | undefined;
      try {
        existing = JSON.parse(await readFile(file, "utf8"));
      } catch (error) {
        if (errorCode(error) !== "ENOENT") throw error;
      }
      if (existing) {
        if (existing.fingerprint !== fingerprint)
          throw new Error(
            "Cette tentative de commande a été modifiée. Revenez au panier avant de réessayer.",
          );
        return;
      }
      const temp = path.join(folder, `${randomUUID()}.tmp`);
      try {
        await writeFile(
          temp,
          JSON.stringify({
            requestId: order.requestId,
            code: payment.code,
            cents: Math.round(payment.creditApplied * 100),
            fingerprint,
          }),
          { mode: 0o600 },
        );
        await rename(temp, file);
      } finally {
        await unlink(temp).catch(() => {});
      }
    },
    async release(requestId: string) {
      await unlink(path.join(folder, `${requestId}.json`)).catch((error) => {
        if (errorCode(error) !== "ENOENT") throw error;
      });
    },
    async transaction<T>(work: () => T | PromiseLike<T>): Promise<T> {
      const run = tail.then(work);
      tail = run.catch(() => {});
      return run;
    },
  };
}
