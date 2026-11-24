import { test } from "node:test";
import assert from "node:assert/strict";
import { products } from "../shared/catalog.ts";
import {
  normalizeCart,
  addCartItem,
  changeCartQuantity,
} from "../shared/domain/cart.ts";
import { MAX_QUANTITY } from "../shared/domain/constants.ts";

const plateau = products.find((p) => p.id === "plateau");
test("migrates and merges legacy plateau formats without retaining client fields", () => {
  const raw = [
    { id: "plateau-apero", option: "4 personnes", quantity: 2, price: 0 },
    { id: "plateau", option: "4/5 personnes", quantity: 3 },
  ];
  assert.deepEqual(normalizeCart(raw), [
    { id: "plateau", option: "4/5 personnes", quantity: 5 },
  ]);
  assert.equal(raw[0].id, "plateau-apero");
});
test("ignores corrupted storage and caps merged quantities", () => {
  assert.deepEqual(normalizeCart(null), []);
  assert.deepEqual(
    normalizeCart([
      null,
      {},
      { id: "inconnu", option: "250 g", quantity: 1 },
      { id: "comte", option: "250 g", quantity: 1.5 },
    ]),
    [],
  );
  assert.deepEqual(
    normalizeCart([
      { id: "plateau", option: "6/8 personnes", quantity: 12 },
      { id: "plateau-table", option: "8 personnes", quantity: 12 },
    ]),
    [{ id: "plateau", option: "6/8 personnes", quantity: MAX_QUANTITY }],
  );
});
test("adds several items atomically and keeps distinct formats separate", () => {
  const initial = [{ id: "plateau", option: "4/5 personnes", quantity: 2 }];
  const next = addCartItem(initial, plateau, "4/5 personnes", 3);
  assert.equal(next[0].quantity, 5);
  assert.equal(initial[0].quantity, 2);
  assert.equal(addCartItem(next, plateau, "6/8 personnes", 2).length, 2);
  assert.strictEqual(addCartItem(next, plateau, "invalide", 1), next);
});
test("enforces the same quantity cap for quick shop and cart updates", () => {
  const cart = addCartItem([], plateau, "4/5 personnes", MAX_QUANTITY);
  assert.equal(
    addCartItem(cart, plateau, "4/5 personnes", 2)[0].quantity,
    MAX_QUANTITY,
  );
  assert.equal(changeCartQuantity(cart, 0, 1)[0].quantity, MAX_QUANTITY);
  assert.deepEqual(
    changeCartQuantity([{ ...cart[0], quantity: 1 }], 0, -1),
    [],
  );
});
test("retains independent preparations and comments through storage normalization", () => {
  const config = {
    occasion: "dinatoire",
    extras: ["fruits", "charcuterie"],
    comment: " Sans bleu ",
  };
  const first = addCartItem([], plateau, "4/5 personnes", 1, config);
  const second = addCartItem(first, plateau, "4/5 personnes", 1, {
    ...config,
    extras: ["charcuterie", "fruits"],
  });
  assert.equal(second.length, 1);
  assert.equal(second[0].quantity, 2);
  const different = addCartItem(second, plateau, "4/5 personnes", 1, {
    occasion: "fin-de-repas",
    extras: [],
    comment: "",
  });
  assert.equal(different.length, 2);
  assert.equal(
    normalizeCart(JSON.parse(JSON.stringify(different)))[0].customization
      .comment,
    "Sans bleu",
  );
  assert.equal(
    addCartItem(different, plateau, "4/5 personnes", 1, {
      ...config,
      occasion: "fin-de-repas",
    }),
    different,
  );
});
test("adds a raclette assortment atomically without dropping any variety", async () => {
  const { addCartItems } = await import("../shared/domain/cart.ts");
  const raclette = products.find((p) => p.id === "raclette");
  const entries = ["Nature", "Fumée"].map((option) => ({
    product: raclette,
    option,
    customization: { portions: 2, extras: [], comment: "" },
  }));
  const result = addCartItems([], entries);
  assert.equal(result.length, 2);
  assert.deepEqual(normalizeCart(result), result);
  const full = Array.from({ length: 30 }, (_, i) => ({
    id: "plateau",
    option: "4/5 personnes",
    quantity: 1,
    customization: { occasion: "dinatoire", extras: [], comment: String(i) },
  }));
  assert.strictEqual(addCartItems(full, entries), full);
  assert.strictEqual(
    addCartItems([], [...entries, { product: raclette, option: "inconnu" }])
      .length,
    0,
  );
});
test("rejects excess quantities without a partial addition or false success", async () => {
  const { addCartItems } = await import("../shared/domain/cart.ts");
  const initial = addCartItem([], plateau, "4/5 personnes", 19);
  assert.strictEqual(
    addCartItem(initial, plateau, "4/5 personnes", 2),
    initial,
  );
  assert.strictEqual(
    addCartItem(initial, plateau, "4/5 personnes", 0),
    initial,
  );
  assert.strictEqual(
    addCartItem(initial, plateau, "4/5 personnes", 1.5),
    initial,
  );
  assert.strictEqual(
    addCartItems(initial, [
      { product: plateau, option: "6/8 personnes" },
      { product: plateau, option: "4/5 personnes", quantity: 2 },
    ]),
    initial,
  );
});
test("a malformed stored item cannot discard the other valid cart lines", () => {
  const valid = { id: "plateau", option: "4/5 personnes", quantity: 1 };
  const malformed = { id: "plateau", option: { toString: null }, quantity: 1 };
  assert.deepEqual(normalizeCart([malformed, valid]), [valid]);
  assert.deepEqual(
    normalizeCart([
      {
        ...valid,
        customization: {
          occasion: { toString: null },
          extras: [],
          comment: "",
        },
      },
      valid,
    ]),
    [valid],
  );
});
test("money totals remain exact for decimal prices and different preparations", async () => {
  const { selectionTotal } = await import("../shared/domain/customization.ts");
  const cart = Array.from({ length: 10 }, (_, index) => ({
    id: "raclette",
    option: "Nature",
    quantity: 1,
    customization: { portions: 1, extras: [], comment: String(index) },
  }));
  assert.equal(selectionTotal(cart), 69);
  assert.equal(selectionTotal([{ ...cart[0], quantity: 3 }]), 20.7);
});

test("editing a comment preserves position, merges identical preparations and rejects excess quantities", async () => {
  const { changeCartComment } = await import("../shared/domain/cart.ts");
  const config = { occasion: "fin-de-repas", extras: [], comment: "sans bleu" };
  const first = {
    id: "plateau",
    option: "4/5 personnes",
    quantity: 2,
    customization: config,
  };
  const second = {
    ...first,
    quantity: 3,
    customization: { ...config, comment: "envie de chèvre" },
  };
  const initial = [first, second];
  const edited = changeCartComment(initial, 0, "sans chèvre");
  assert.equal(edited[0].customization.comment, "sans chèvre");
  assert.strictEqual(edited[1], second);
  assert.equal(first.customization.comment, "sans bleu");
  const merged = changeCartComment(initial, 0, "envie de chèvre");
  assert.equal(merged.length, 1);
  assert.equal(merged[0].quantity, 5);
  const capped = [{ ...first, quantity: 19 }, second];
  assert.strictEqual(changeCartComment(capped, 0, "envie de chèvre"), capped);
  assert.strictEqual(changeCartComment(initial, 8, "test"), initial);
});

test("cart and checkout share the same formats and cent-exact line totals", async () => {
  const { lineTotal, selectionFormat, accompanimentLabels } =
    await import("../shared/domain/customization.ts");
  const raclette = {
    id: "raclette",
    option: "Nature",
    quantity: 3,
    customization: { portions: 2, extras: ["charcuterie"], comment: "" },
  };
  assert.equal(lineTotal(raclette), 41.4);
  assert.equal(selectionFormat(raclette), "2 portions · 500 g");
  assert.deepEqual(accompanimentLabels(raclette), ["Charcuterie"]);
  assert.equal(
    selectionFormat({
      id: "fondue",
      option: "Suisse",
      customization: { people: 6 },
    }),
    "6 personnes",
  );
  assert.equal(
    selectionFormat({ id: "plateau", option: "10/12 personnes" }),
    "10/12 personnes",
  );
  assert.equal(lineTotal({ id: "inconnu", quantity: 1 }), undefined);
});

test("confirmed prices remain frozen while cart prices still reject supplied snapshots", async () => {
  const { orderLineTotal, lineTotal } =
    await import("../shared/domain/customization.ts");
  const saved = {
    id: "raclette",
    name: "Raclette",
    option: "Nature",
    quantity: 3,
    unitPrice: 12.34,
    customization: { portions: 1, extras: [], comment: "" },
  };
  assert.equal(orderLineTotal(saved), 37.02);
  assert.equal(
    lineTotal(saved),
    20.7,
    "Cart pricing must ignore a client-supplied unitPrice",
  );
  assert.equal(orderLineTotal({ ...saved, id: "archived", unitPrice: 0 }), 0);
  assert.equal(orderLineTotal({ ...saved, unitPrice: undefined }), undefined);
});

test("cart identity is stable for reordered extras and unambiguous product/option pairs", async () => {
  const { cartLineKey, sameCartLine } =
    await import("../shared/domain/customization.ts");
  const line = {
    id: "plateau",
    option: "4/5 personnes",
    quantity: 1,
    customization: { extras: ["fruits", "coing"], comment: " sans bleu " },
  };
  const reordered = {
    ...line,
    quantity: 3,
    customization: {
      ...line.customization,
      extras: ["coing", "fruits"],
      comment: "sans bleu",
    },
  };
  assert.equal(cartLineKey(line), cartLineKey(reordered));
  assert.equal(sameCartLine(line, reordered), true);
  assert.notEqual(
    cartLineKey({ id: "ab", option: "c", quantity: 1 }),
    cartLineKey({ id: "a", option: "bc", quantity: 1 }),
  );
});
