export interface MissingLine {
  position: number;
  name: string;
  option: string;
  quantity: number;
  amountCents: number;
}
export type ShortageState =
  "awaiting_choice" | "resolved" | "needs_review" | "refund_pending";
export interface ShortageView {
  id: string;
  reference: string;
  amountCents: number;
  items: MissingLine[];
  reason: string;
  state: ShortageState;
  choice: "voucher" | "refund" | null;
  simulation: boolean;
  expiresAt: string;
  createdAt: string;
  cardCents: number;
  restoredCents: number;
  voucher?: {
    code: string;
    amountCents: number;
    balanceCents: number;
    expiresAt: string;
  };
}
export const shortageMoney = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
