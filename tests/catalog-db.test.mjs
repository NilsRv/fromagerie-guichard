import { productAvailable } from "../shared/catalog.ts";
import {
  visibleOptions,
  visiblePeopleOptions,
  defaultPlateauTypes,
} from "../shared/plateau.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { migrate } from "./helpers/database.mjs";
import { eq } from "drizzle-orm";
import { createDatabase } from "../server/db/client.ts";
import { createPostgresStore } from "../server/storage/postgres.ts";
import {
  createCatalogService,
  ensureCatalog,
} from "../server/catalog/store.ts";
import { catalogChanges, orders } from "../server/db/schema.ts";
import { pickupDays } from "../shared/domain/pickup.ts";
import { demoCheckout } from "./fixtures/checkout.js";
import { startTestServer } from "./helpers/server.mjs";
import { loginShop } from "./helpers/auth.mjs";

test("Catalogue PostgreSQL : édition, prix autoritaires, concurrence, stock, historiques et photos", async () => {
  assert.ok(process.env.TEST_DATABASE_URL, "Base jetable dédiée requise.");
  const connection = createDatabase(process.env.TEST_DATABASE_URL),
    { db } = connection;
  let server;
  try {
    await migrate(db, {
      migrationsFolder: fileURLToPath(
        new URL("../server/db/migrations", import.meta.url),
      ),
    });
    const store = await createPostgresStore(
        process.env.TEST_DATABASE_URL,
        connection,
      ),
      service = createCatalogService(db);
    await ensureCatalog(db);
    const initial = await service.read();
    assert.ok(initial.products.length >= 9);
    let snapshot = initial;
    const save = async (kind, value) =>
      (snapshot = await service.save(
        kind,
        value.id,
        { revision: snapshot.revision, requestId: randomUUID(), data: value },
        "test-staff",
      ));
    const product = () =>
      structuredClone(snapshot.products.find((p) => p.id === "plateau"));
    const day = pickupDays()[0];
    const body = () => ({
      ...demoCheckout,
      requestId: randomUUID(),
      catalogRevision: snapshot.revision,
      name: "Client catalogue",
      email: "client@example.test",
      phone: "0600000000",
      date: day.date,
      slot: day.slots[0],
      consent: true,
      note: "",
      items: [
        {
          id: "plateau",
          option: "4/5 personnes",
          quantity: 1,
          customization: { occasion: "fin-de-repas", extras: [], comment: "" },
          unitPrice: 0.01,
        },
      ],
    });
    const stale = body();
    let p = product();
    p.prices["4/5 personnes"] = 40;
    await save("product", p);
    await assert.rejects(
      store.submit(stale, new Date(), () => {}),
      (e) => e.status === 409,
    );
    assert.equal(
      (
        await db
          .select()
          .from(orders)
          .where(eq(orders.requestId, stale.requestId))
      ).length,
      0,
    );
    const input = body(),
      saved = await store.submit(input, new Date(), () => {});
    assert.equal(saved.order.payment.amount, 40);
    assert.equal(saved.order.items[0].unitPrice, 40);
    p = product();
    p.name = "Plateau du comptoir";
    p.prices["4/5 personnes"] = 42;
    await save("product", p);
    await ensureCatalog(db);
    assert.equal(
      (await service.read()).products.find((p) => p.id === "plateau").prices[
        "4/5 personnes"
      ],
      42,
    );
    const replay = await store.submit(
      { ...input, catalogRevision: snapshot.revision },
      new Date(),
      () => {},
    );
    assert.equal(replay.created, false);
    assert.equal(replay.order.items[0].unitPrice, 40);
    assert.equal(replay.order.items[0].name, saved.order.items[0].name);
    // Same request is idempotent; competing revisions cannot overwrite another editor.
    const edit = {
      revision: snapshot.revision,
      requestId: randomUUID(),
      data: { ...product(), description: "Description catalogue" },
    };
    const duplicate = await Promise.all([
      service.save("product", "plateau", edit, "test"),
      service.save("product", "plateau", edit, "test"),
    ]);
    assert.equal(duplicate[0].revision, duplicate[1].revision);
    snapshot = duplicate[0];
    assert.equal(
      (
        await db
          .select()
          .from(catalogChanges)
          .where(eq(catalogChanges.requestId, edit.requestId))
      ).length,
      1,
    );
    const edits = await Promise.allSettled(
      ["A", "B"].map((name) =>
        service.save(
          "product",
          "plateau",
          {
            revision: snapshot.revision,
            requestId: randomUUID(),
            data: { ...product(), name },
          },
          "test",
        ),
      ),
    );
    assert.equal(
      edits.filter((result) => result.status === "fulfilled").length,
      1,
    );
    snapshot = await service.read();
    await assert.rejects(
      service.save(
        "product",
        "plateau",
        {
          revision: snapshot.revision,
          requestId: randomUUID(),
          create: true,
          data: product(),
        },
        "test",
      ),
      (e) => e.status === 400,
    );
    const invalid = product();
    invalid.prices["4/5 personnes"] = 4.123;
    await assert.rejects(save("product", invalid), (e) => e.status === 400);
    const removed = product();
    removed.options = removed.options.slice(1);
    await save("product", removed);
    assert.ok(!product().options.includes("4/5 personnes"));
    await save("product", {
      ...removed,
      options: ["4/5 personnes", ...removed.options],
      prices: { ...removed.prices, "4/5 personnes": 42 },
    });
    p = product();
    p.unavailableOptions = ["4/5 personnes"];
    await save("product", p);
    await assert.rejects(
      store.submit(body(), new Date(), () => {}),
      (e) => e.status === 400,
    );
    assert.equal((await store.quote(undefined, body().items)).ok, false);
    p = product();
    p.unavailableOptions = [];
    await save("product", p);
    const extra = {
      id: "test-crackers",
      label: "Crackers",
      detail: "Un sachet",
      price: 2.25,
      compatibleProducts: ["plateau"],
      available: true,
    };
    await save("extra", extra);
    const accompanied = body();
    accompanied.items[0].customization = {
      occasion: "dinatoire",
      extras: [extra.id],
      extraLabels: ["FAUX"],
      comment: "",
    };
    const actual = await store.submit(accompanied, new Date(), () => {});
    assert.equal(actual.order.payment.amount, 44.25);
    assert.deepEqual(actual.order.items[0].customization.extraLabels, [
      "Crackers",
    ]);
    await save("extra", { ...extra, available: false });
    await assert.rejects(
      store.submit(
        {
          ...accompanied,
          requestId: randomUUID(),
          catalogRevision: snapshot.revision,
        },
        new Date(),
        () => {},
      ),
      (e) => e.status === 400,
    );
    const coing = structuredClone(
      snapshot.products.find((p) => p.id === "coing"),
    );
    coing.prices[coing.options[0]] = 6.25;
    await save("product", coing);
    assert.equal(snapshot.extras.find((e) => e.id === "coing").price, 6.25);
    coing.available = false;
    await save("product", coing);
    assert.equal(
      snapshot.extras.find((e) => e.id === "coing").available,
      false,
    );
    assert.equal(snapshot.extras.find((e) => e.id === "coing").enabled, true);
    coing.available = true;
    await save("product", coing);
    assert.equal(snapshot.extras.find((e) => e.id === "coing").available, true);
    const newProduct = {
      id: `miel-${randomUUID().slice(0, 8)}`,
      category: "autres-produits",
      name: "Miel test",
      description: "Miel",
      detail: "Miel de test",
      allergens: "",
      image: "pate-de-coing.webp",
      active: true,
      available: true,
      options: ["1 pot"],
      prices: { "1 pot": 9.95 },
    };
    await save("product", newProduct);
    const newInput = body();
    newInput.items = [
      { id: newProduct.id, option: "1 pot", quantity: 1, unitPrice: 0.01 },
    ];
    assert.equal(
      (await store.submit(newInput, new Date(), () => {})).order.payment.amount,
      9.95,
    );
    await save("product", { ...newProduct, active: false });
    await assert.rejects(
      store.submit(
        {
          ...newInput,
          requestId: randomUUID(),
          catalogRevision: snapshot.revision,
        },
        new Date(),
        () => {},
      ),
      (e) => e.status === 400,
    );
    server = await startTestServer({
      databaseUrl: process.env.TEST_DATABASE_URL,
    });
    assert.equal((await fetch(server.base + "/api/admin/catalog")).status, 401);
    const identity = await loginShop(server.base, db),
      headers = identity.headers();
    const publicSnapshot = await (
      await fetch(server.base + "/api/catalog")
    ).json();
    assert.equal(publicSnapshot.revision, snapshot.revision);
    assert.equal(publicSnapshot.images, undefined);
    const apiQuote = await fetch(server.base + "/api/discounts/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: body().items,
        code: "",
        catalogRevision: snapshot.revision,
      }),
    });
    assert.equal(apiQuote.status, 200);
    assert.equal((await apiQuote.json()).subtotal, 42);
    const bytes = await readFile(
      new URL("../assets/pate-de-coing.webp", import.meta.url),
    );
    const upload = await fetch(server.base + "/api/admin/catalog/images", {
      method: "POST",
      headers: { ...headers, "Content-Type": "image/webp" },
      body: bytes,
    });
    assert.equal(upload.status, 200);
    const photo = await upload.json();
    const image = await fetch(server.base + photo.url);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get("content-type"), "image/webp");
    assert.match(image.headers.get("cache-control"), /immutable/);
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
    p = product();
    p.image = photo.url;
    await save("product", p);
    assert.equal(
      (
        await fetch(server.base + "/api/admin/catalog/images", {
          method: "POST",
          headers: { ...headers, "Content-Type": "image/webp" },
          body: "<svg onload='alert(1)'/>",
        })
      ).status,
      400,
    );
    p = product();
    p.plateauTypes = structuredClone(defaultPlateauTypes);
    p.plateauTypes[0] = {
      ...p.plateauTypes[0],
      name: "Après repas",
      priceAdjustment: 4.75,
    };
    p.optionLabels = { "4/5 personnes": "4 à 6 personnes" };
    p.optionDescriptions = { "4/5 personnes": "Pour une petite table" };
    p.noteSuggestions = ["Sans bleu"];
    p.photos = [photo.url, "plateau2.webp"];
    p.hiddenOptions = ["10/12 personnes"];
    await save("product", p);
    const restored = product();
    assert.equal(restored.plateauTypes[0].priceAdjustment, 4.75);
    assert.deepEqual(restored.photos, [photo.url, "plateau2.webp"]);
    assert.deepEqual(restored.noteSuggestions, ["Sans bleu"]);
    const configured = await store.submit(body(), new Date(), () => {});
    assert.equal(configured.order.items[0].unitPrice, 46.75);
    assert.equal(
      configured.order.items[0].customization.occasionLabel,
      "Après repas",
    );
    assert.equal(
      configured.order.items[0].customization.formatLabel,
      "4 à 6 personnes",
    );
    await assert.rejects(
      save("product", { ...restored, photos: Array(6).fill("plateau1.webp") }),
      (e) => e.status === 400,
    );
    await assert.rejects(
      save("product", {
        ...restored,
        plateauTypes: [{ ...restored.plateauTypes[0], extraIds: ["inconnu"] }],
      }),
      (e) => e.status === 400,
    );
    const again = product();
    again.plateauTypes[0].name = "Nouveau nom";
    again.prices["4/5 personnes"] = 100;
    await save("product", again);
    const historic = (await store.list()).find(
      (order) => order.reference === configured.order.reference,
    );
    assert.equal(historic.items[0].customization.occasionLabel, "Après repas");
    assert.equal(historic.items[0].unitPrice, 46.75);
    const seasonalProduct = (id) =>
      structuredClone(snapshot.products.find((product) => product.id === id));
    let raclette = seasonalProduct("raclette");
    raclette.hiddenOptions = ["Nature"];
    await save("product", raclette);
    assert.deepEqual(seasonalProduct("raclette").hiddenOptions, ["Nature"]);
    assert.equal(
      productAvailable(seasonalProduct("raclette"), "Nature"),
      false,
    );
    assert.ok(!visibleOptions(seasonalProduct("raclette")).includes("Nature"));
    raclette = seasonalProduct("raclette");
    raclette.options = raclette.options.filter((option) => option !== "Nature");
    raclette.hiddenOptions = [];
    raclette.unavailableOptions = raclette.unavailableOptions.filter(
      (option) => option !== "Nature",
    );
    await save("product", raclette);
    assert.ok(!seasonalProduct("raclette").options.includes("Nature"));
    let fondue = seasonalProduct("fondue");
    fondue.hiddenOptions = ["Suisse"];
    fondue.hiddenPeopleOptions = [6];
    await save("product", fondue);
    assert.deepEqual(visiblePeopleOptions(seasonalProduct("fondue")), [4, 10]);
    assert.equal(
      productAvailable(seasonalProduct("fondue"), "Savoyarde", 6),
      false,
    );
    assert.equal(
      productAvailable(seasonalProduct("fondue"), "Suisse", 4),
      false,
    );
    await assert.rejects(
      store.submit(
        {
          ...body(),
          items: [
            {
              id: "fondue",
              option: "Savoyarde",
              quantity: 1,
              customization: { people: 6, extras: [], comment: "" },
            },
          ],
        },
        new Date(),
        () => {},
      ),
      (error) => error.status === 400 || error.status === 409,
    );
    await assert.rejects(
      save("product", {
        ...seasonalProduct("fondue"),
        hiddenPeopleOptions: [20],
      }),
      (error) => error.status === 400,
    );
    fondue = seasonalProduct("fondue");
    fondue.options = ["Savoyarde"];
    fondue.hiddenOptions = [];
    fondue.peopleOptions = [4, 10];
    fondue.hiddenPeopleOptions = [];
    fondue.unavailableOptions = [];
    fondue.unavailablePeople = {};
    await save("product", fondue);
    assert.deepEqual(seasonalProduct("fondue").options, ["Savoyarde"]);
    assert.deepEqual(seasonalProduct("fondue").peopleOptions, [4, 10]);
    assert.equal(
      productAvailable(seasonalProduct("fondue"), "Savoyarde", 6),
      false,
    );
    assert.ok(!("6" in seasonalProduct("fondue").pricesByPeople.Savoyarde));
    await assert.rejects(
      save("product", { ...seasonalProduct("fondue"), options: [] }),
      (error) => error.status === 400,
    );
    await assert.rejects(
      save("product", { ...seasonalProduct("fondue"), peopleOptions: [] }),
      (error) => error.status === 400,
    );
    const quoteStale = await fetch(server.base + "/api/discounts/quote", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: body().items,
        catalogRevision: initial.revision,
      }),
    });
    assert.equal(quoteStale.status, 409);
  } finally {
    await server?.close();
    await connection.close();
  }
});
