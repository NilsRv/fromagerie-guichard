// Current demo contracts. Production payment and order states will be introduced
// with their persistence layer, rather than pretending they are already active.
export interface Product {
  id: string;
  active?: boolean;
  available?: boolean;
  unavailableOptions?: string[];
  unavailablePeople?: Record<string, number[]>;
  category: string;
  name: string;
  detail: string;
  image: string;
  photos?: string[];
  plateauTypes?: PlateauType[];
  optionLabels?: Record<string, string>;
  optionDescriptions?: Record<string, string>;
  hiddenOptions?: string[];
  hiddenPeopleOptions?: number[];
  noteSuggestions?: string[];
  options: string[];
  allergens: string;
  description?: string;
  usage?: string;
  tag?: string;
  portionGrams?: number;
  peopleOptions?: number[];
  compositions?: Record<string, string>;
  weightLabels?: Record<string, string>;
  pricePerKg?: number;
  prices?: Record<string, number>;
  pricesByPeople?: Record<string, Record<number, number>>;
}

export interface PlateauType {
  id: string;
  name: string;
  description: string;
  accompaniments: boolean;
  extraIds: string[];
  available: boolean;
  visible: boolean;
  priceAdjustment: number;
}
export type Occasion = string;
export interface Customization {
  occasion?: Occasion;
  occasionLabel?: string;
  occasionDescription?: string;
  formatLabel?: string;
  portions?: number;
  people?: number;
  extraLabels?: string[];
  portionGrams?: number;
  extras: string[];
  comment: string;
}
export interface CartLine {
  id: string;
  option: string;
  quantity: number;
  customization?: Customization;
}
export interface CartEntry {
  product: Pick<Product, "id">;
  option: string;
  quantity?: number;
  customization?: Customization;
}
export interface OrderLine extends CartLine {
  name: string;
  unitPrice?: number;
  supplementToConfirm?: boolean;
}
export interface BillingAddress {
  name: string;
  address: string;
  line2: string;
  postalCode: string;
  city: string;
  country: string;
}
export type DiscountKind = "percent" | "fixed" | "voucher";
export interface DiscountQuote {
  subtotal: number;
  discount: number;
  creditApplied: number;
  total: number;
  code?: string;
  kind?: DiscountKind;
  label?: string;
  balanceAfter?: number;
}
export interface DemoPayment extends DiscountQuote {
  method: "none" | "card";
  mode: "simulation";
  status: "Aucun paiement requis" | "Simulé";
  amount: number;
  currency: "EUR";
}
export interface ValidatedOrder {
  name: string;
  phone: string;
  email: string;
  billingAddress: BillingAddress;
  payment: DemoPayment;
  date: string;
  slot: string;
  note: string;
  items: OrderLine[];
  consent: true;
  requestId: string;
}
export const orderStatuses = [
  "À confirmer",
  "Confirmée",
  "Prête",
  "Retirée",
  "Annulée",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];
export interface StoredOrder extends ValidatedOrder {
  reference: string;
  status: OrderStatus;
  createdAt: string;
  updatedAt?: string;
}
export type OrderConfirmation = Pick<
  StoredOrder,
  "reference" | "status" | "payment" | "items"
>;

export interface VoucherUse {
  requestId: string;
  code: string;
  cents: number;
  fingerprint: string;
}
export type ValidationResult<T> =
  { ok: true; value: T } | { ok: false; message: string };

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export interface PickupClosure {
  date: string;
  period: "morning" | "afternoon";
  reason: string;
}
