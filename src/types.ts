import type { Dispatch, SetStateAction } from "react";
import type {
  BillingAddress,
  CartEntry,
  CartLine,
  Customization,
  Product,
  OrderConfirmation,
  ValidatedOrder,
} from "../shared/domain/types";

export type AddToCart = (
  product: Product,
  option: string,
  quantity?: number,
  customization?: Customization,
) => void;
export type AddManyToCart = (entries: CartEntry[]) => void;
export interface PurchaseProps {
  product: Product;
  cart: CartLine[];
  onAdd: AddToCart;
  onAddMany: AddManyToCart;
}
export type SetCart = Dispatch<SetStateAction<CartLine[]>>;
export interface CheckoutDraft {
  name?: string;
  phone?: string;
  email?: string;
  date?: string;
  slot?: string;
  note?: string;
  consent?: boolean;
  requestId?: string;
  discountCode?: string;
  billingAddress?: Partial<BillingAddress>;
}
export type CheckoutReceipt = Pick<
  ValidatedOrder,
  "name" | "phone" | "email" | "date" | "slot" | "note" | "billingAddress"
> &
  OrderConfirmation;
