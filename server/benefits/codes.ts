import { createHash } from "node:crypto";
export const voucherCodeHash = (code: string) =>
  createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
