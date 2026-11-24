import type { emailSettings } from "../config/environment.ts";
export type DeliveryConfig = NonNullable<ReturnType<typeof emailSettings>>;

export type EmailEvent =
  | "accepted_customer"
  | "accepted_shop"
  | "ready"
  | "cancelled"
  | "shortage_choice"
  | "shortage_voucher"
  | "shortage_refund";
export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}
export interface BrevoMessage {
  sender: { name: string; email: string };
  to: { email: string }[];
  subject: string;
  textContent: string;
  htmlContent: string;
  headers: { IdempotencyKey: string };
}
