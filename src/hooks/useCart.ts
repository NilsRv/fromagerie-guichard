import { useCallback, useEffect, useState } from "react";
import { readCart, addCartItem, addCartItems } from "../../shared/domain/cart";
import { CART_STORAGE_KEY } from "../../shared/domain/constants";
import type {
  CartEntry,
  Customization,
  Product,
} from "../../shared/domain/types.ts";
export function useCart() {
  const [cart, setCart] = useState(readCart);
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {}
  }, [cart]);
  const add = useCallback(
    (
      product: Product,
      option: string,
      quantity = 1,
      customization?: Customization,
    ) =>
      setCart((current) =>
        addCartItem(current, product, option, quantity, customization),
      ),
    [],
  );
  const addMany = useCallback(
    (entries: CartEntry[]) =>
      setCart((current) => addCartItems(current, entries)),
    [],
  );
  return { cart, setCart, add, addMany };
}
