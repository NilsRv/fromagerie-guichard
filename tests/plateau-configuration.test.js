import { test } from "node:test";
import assert from "node:assert/strict";
import { seedProducts, seedExtras, lineAvailable } from "../shared/catalog.ts";
import {
  defaultPlateauTypes,
  visibleOptions,
  productPhotos,
} from "../shared/plateau.ts";
import {
  lineUnitPrice,
  normalizeCustomization,
  selectionName,
  selectionFormat,
  orderLineTotal,
} from "../shared/domain/customization.ts";
import { validateCart } from "../server/validation.ts";
import { isCatalogSnapshot } from "../src/api/contracts.ts";
function fixture() {
  const product = structuredClone(
    seedProducts.find((product) => product.id === "plateau"),
  );
  product.plateauTypes = structuredClone(defaultPlateauTypes);
  product.plateauTypes[1] = {
    ...product.plateauTypes[1],
    name: "Apéritif",
    priceAdjustment: 7.35,
    extraIds: ["coing"],
  };
  product.optionLabels = { "4/5 personnes": "4 à 6 personnes" };
  return {
    revision: 1,
    products: [product],
    extras: structuredClone(seedExtras),
  };
}
const line = () => ({
  id: "plateau",
  option: "4/5 personnes",
  quantity: 2,
  customization: {
    occasion: "dinatoire",
    extras: ["coing"],
    comment: "sans bleu",
  },
});
test("plateaux: supplement and allowed accompaniments use authoritative catalogue values", () => {
  const catalog = fixture();
  assert.equal(lineUnitPrice(line(), catalog), 47.35);
  assert.equal(validateCart([line()], catalog).ok, true);
  assert.equal(
    normalizeCustomization(
      catalog.products[0],
      { ...line().customization, extras: ["fruits"] },
      catalog,
    ),
    null,
  );
  assert.equal(
    validateCart(
      [
        {
          ...line(),
          customization: { ...line().customization, occasion: "inventé" },
        },
      ],
      catalog,
    ).ok,
    false,
  );
  catalog.products[0].plateauTypes[1].available = false;
  assert.equal(lineAvailable(line(), catalog), false);
  assert.equal(validateCart([line()], catalog).ok, false);
});
test("plateaux: renamed formats retain their reference and orders freeze names, prices and descriptions", () => {
  const catalog = fixture();
  const order = validateCart([line()], catalog);
  assert.equal(order.ok, true);
  const item = order.items[0];
  assert.equal(item.option, "4/5 personnes");
  assert.equal(selectionName(item), "plateau apéritif");
  assert.equal(selectionFormat(item), "4 à 6 personnes");
  assert.equal(orderLineTotal(item), 94.7);
  catalog.products[0].plateauTypes[1].name = "Autre nom";
  catalog.products[0].prices["4/5 personnes"] = 100;
  assert.equal(selectionName(item), "plateau apéritif");
  assert.equal(orderLineTotal(item), 94.7);
});
test("plateaux: hidden formats, ordered galleries and new payload contracts", () => {
  const catalog = fixture(),
    product = catalog.products[0];
  product.hiddenOptions = ["4/5 personnes"];
  assert.equal(validateCart([line()], catalog).ok, false);
  assert.deepEqual(visibleOptions(product), [
    "6/8 personnes",
    "10/12 personnes",
  ]);
  product.photos = ["plateau2.webp", "plateau1.webp"];
  assert.deepEqual(productPhotos(product), product.photos);
  assert.equal(isCatalogSnapshot(catalog), true);
  product.photos = Array(6).fill("plateau1.webp");
  assert.equal(isCatalogSnapshot(catalog), false);
  product.photos = ["plateau1.webp"];
  product.plateauTypes[0].priceAdjustment = -5;
  assert.equal(isCatalogSnapshot(catalog), false);
});
