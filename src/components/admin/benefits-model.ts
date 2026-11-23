export interface Voucher {
  id: string;
  label: string;
  code: string | null;
  initial: number;
  balance: number;
  reserved: number;
  state: string;
  issuedAt: string;
  expiresAt: string;
  sourceReference: string | null;
}
export interface Promotion {
  id: string;
  code: string;
  label: string;
  kind: "fixed" | "percent";
  value: number;
  minimumCents: number;
  startsAt: string;
  expiresAt: string;
  maxUses: number | null;
  enabled: boolean;
  revision: number;
  uses: number;
}
export interface Report {
  vouchers: Voucher[];
  promotions: Promotion[];
}
export interface Movement {
  kind?: string;
  amountCents?: number;
  discountCents?: number;
  createdAt: string;
  reference: string | null;
}
export type Draft = {
  id?: string;
  revision?: number;
  code: string;
  label: string;
  kind: "fixed" | "percent";
  value: string;
  minimum: string;
  startsAt: string;
  expiresAt: string;
  maxUses: string;
  enabled: boolean;
};
