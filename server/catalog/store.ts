import { appEnvironment } from "../config/environment.ts";
import { validateCatalogImage } from "./webp.ts";
import { createHash } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import type { createDatabase } from "../db/client.ts";
import type { VoucherTransaction } from "../db/vouchers.ts";
import {
  catalogProducts,
  catalogVariants,
  catalogExtras,
  catalogState,
  catalogImages,
  catalogChanges,
} from "../db/schema.ts";
import {
  seedProducts,
  seedExtras,
  type CatalogSnapshot,
} from "../../shared/catalog.ts";
import type { Product } from "../../shared/domain/types.ts";
import { isRecord } from "../../shared/domain/types.ts";
import { RequestError, requestId } from "../storage/contracts.ts";
import { catalogImageNames, uploadedImagePattern } from "./images.ts";
type Database = ReturnType<typeof createDatabase>["db"];
const fail = (message: string): never => {
  throw new RequestError(400, message);
};
const cents = (n: unknown) => {
  if (
    typeof n !== "number" ||
    !Number.isFinite(n) ||
    n < 0 ||
    n > 10000 ||
    Math.abs(n * 100 - Math.round(n * 100)) > 0.00001
  )
    return fail(
      "Indiquez un prix entre 0 et 10 000 €, avec deux décimales maximum.",
    );
  return Math.round(n * 100);
};
const string = (n: unknown, max: number, required = false) => {
  if (typeof n !== "string" || n.length > max || (required && !n.trim()))
    return fail(
      "Complétez les informations du produit et respectez les longueurs indiquées.",
    );
  return n.trim();
};
const slug = (id: unknown): string =>
  typeof id === "string" && /^[a-z0-9][a-z0-9-]{1,59}$/.test(id)
    ? id
    : fail("Référence invalide (lettres minuscules, chiffres et tirets).");
function parseProduct(id: string, raw: unknown): Product {
  if (
    !isRecord(raw) ||
    raw.id !== id ||
    typeof raw.active !== "boolean" ||
    typeof raw.available !== "boolean"
  )
    return fail("Produit invalide.");
  const category = string(raw.category, 30, true);
  const reserved: Record<string, string> = {
    plateau: "plateaux",
    raclette: "raclettes",
    fondue: "fondues",
  };
  if (
    reserved[id]
      ? category !== reserved[id]
      : !["autres-produits", "fromages"].includes(category)
  )
    return fail("Catégorie invalide.");
  if (
    !Array.isArray(raw.options) ||
    !raw.options.length ||
    raw.options.length > 20
  )
    return fail("Prévoyez entre 1 et 20 formats.");
  const options = raw.options.map((n) => string(n, 60, true));
  if (new Set(options).size !== options.length)
    return fail("Les noms de format doivent être distincts.");
  const product: Product = {
    id,
    category,
    active: raw.active,
    available: raw.available,
    name: string(raw.name, 120, true),
    description: string(raw.description ?? "", 500),
    detail: string(raw.detail, 3000),
    allergens: string(raw.allergens, 1500),
    usage: string(raw.usage ?? "", 160),
    tag: string(raw.tag ?? "", 60),
    image: string(raw.image, 150, true),
    options,
  };
  if (
    !catalogImageNames.includes(product.image) &&
    !uploadedImagePattern.test(product.image)
  )
    return fail(
      "Choisissez une photo de la bibliothèque ou importez une image.",
    );
  if (raw.photos !== undefined) {
    if (
      !Array.isArray(raw.photos) ||
      raw.photos.length < 1 ||
      raw.photos.length > 5
    )
      return fail("Choisissez entre 1 et 5 photos.");
    product.photos = raw.photos.map((value) => string(value, 150, true));
    if (
      new Set(product.photos).size !== product.photos.length ||
      product.photos.some(
        (image) =>
          !catalogImageNames.includes(image) &&
          !uploadedImagePattern.test(image),
      )
    )
      return fail("Photographie invalide ou en double.");
    product.image = product.photos[0];
  }
  if (id === "plateau") {
    for (const key of ["optionLabels", "optionDescriptions"] as const) {
      if (raw[key] !== undefined && !isRecord(raw[key]))
        return fail("Format invalide.");
      const values = isRecord(raw[key]) ? raw[key] : {};
      product[key] = Object.fromEntries(
        options.map((option) => [
          option,
          string(
            values[option] ?? (key === "optionLabels" ? option : ""),
            key === "optionLabels" ? 60 : 500,
            key === "optionLabels",
          ),
        ]),
      );
    }
    if (new Set(Object.values(product.optionLabels!)).size !== options.length)
      return fail("Les noms de format doivent être distincts.");
    if (raw.plateauTypes !== undefined) {
      if (
        !Array.isArray(raw.plateauTypes) ||
        !raw.plateauTypes.length ||
        raw.plateauTypes.length > 10
      )
        return fail("Prévoyez entre 1 et 10 types de plateau.");
      product.plateauTypes = raw.plateauTypes.map((value) => {
        if (
          !isRecord(value) ||
          ["accompaniments", "available", "visible"].some(
            (key) => typeof value[key] !== "boolean",
          ) ||
          !Array.isArray(value.extraIds) ||
          value.extraIds.some((id) => typeof id !== "string")
        )
          return fail("Type de plateau invalide.");
        return {
          id: slug(value.id),
          name: string(value.name, 80, true),
          description: string(value.description, 500),
          accompaniments: value.accompaniments as boolean,
          extraIds: [...new Set(value.extraIds as string[])],
          available: value.available as boolean,
          visible: value.visible as boolean,
          priceAdjustment: cents(value.priceAdjustment) / 100,
        };
      });
      if (
        new Set(product.plateauTypes.map((type) => type.id)).size !==
          product.plateauTypes.length ||
        new Set(
          product.plateauTypes.map((type) =>
            type.name.toLocaleLowerCase("fr-FR"),
          ),
        ).size !== product.plateauTypes.length
      )
        return fail("Les types de plateau doivent être distincts.");
    }
    if (raw.noteSuggestions !== undefined) {
      if (!Array.isArray(raw.noteSuggestions) || raw.noteSuggestions.length > 8)
        return fail("Prévoyez jusqu’à 8 idées de précisions.");
      product.noteSuggestions = raw.noteSuggestions.map((value) =>
        string(value, 100, true),
      );
      if (
        new Set(product.noteSuggestions).size !== product.noteSuggestions.length
      )
        return fail("Les idées de précisions doivent être distinctes.");
    }
  }
  if (
    raw.hiddenOptions !== undefined &&
    (!Array.isArray(raw.hiddenOptions) ||
      raw.hiddenOptions.some((value) => !options.includes(String(value))))
  )
    return fail("Affichage du format invalide.");
  product.hiddenOptions = [...new Set((raw.hiddenOptions ?? []) as string[])];
  const unavailable = raw.unavailableOptions ?? [];
  if (
    !Array.isArray(unavailable) ||
    unavailable.some((n) => typeof n !== "string" || !options.includes(n))
  )
    return fail("Disponibilité d’un format invalide.");
  product.unavailableOptions = [...new Set(unavailable)] as string[];
  if (id === "raclette") {
    if (
      !Number.isInteger(raw.portionGrams) ||
      Number(raw.portionGrams) < 50 ||
      Number(raw.portionGrams) > 1000
    )
      return fail(
        "Le poids d’une portion doit être compris entre 50 et 1 000 g.",
      );
    product.portionGrams = Number(raw.portionGrams);
  }
  if (raw.pricePerKg !== undefined)
    product.pricePerKg = cents(raw.pricePerKg) / 100;
  if (id === "fondue") {
    if (
      !Array.isArray(raw.peopleOptions) ||
      !raw.peopleOptions.length ||
      raw.peopleOptions.length > 12 ||
      raw.peopleOptions.some(
        (n) => !Number.isInteger(n) || Number(n) < 1 || Number(n) > 20,
      )
    )
      return fail("Indiquez de 1 à 12 nombres de convives entre 1 et 20.");
    product.peopleOptions = [...new Set(raw.peopleOptions as number[])].sort(
      (a, b) => a - b,
    );
    if (
      raw.hiddenPeopleOptions !== undefined &&
      (!Array.isArray(raw.hiddenPeopleOptions) ||
        raw.hiddenPeopleOptions.some(
          (count) =>
            !Number.isInteger(count) || !product.peopleOptions!.includes(count),
        ))
    )
      return fail("Affichage du nombre de personnes invalide.");
    product.hiddenPeopleOptions = [
      ...new Set((raw.hiddenPeopleOptions ?? []) as number[]),
    ];
    const matrix = isRecord(raw.pricesByPeople) ? raw.pricesByPeople : {};
    product.pricesByPeople = Object.fromEntries(
      options.map((option) => {
        const values = isRecord(matrix[option]) ? matrix[option] : {};
        return [
          option,
          Object.fromEntries(
            product.peopleOptions!.map((count) => [
              count,
              cents(values[String(count)]) / 100,
            ]),
          ),
        ];
      }),
    );
    const disabled = isRecord(raw.unavailablePeople)
      ? raw.unavailablePeople
      : {};
    product.unavailablePeople = Object.fromEntries(
      options.map((option) => {
        const values = disabled[option] ?? [];
        if (
          !Array.isArray(values) ||
          values.some(
            (n) => !Number.isInteger(n) || !product.peopleOptions!.includes(n),
          )
        )
          return fail("Disponibilité d’un nombre de convives invalide.");
        return [option, [...new Set(values)] as number[]];
      }),
    );
    const compositions = isRecord(raw.compositions) ? raw.compositions : {};
    product.compositions = Object.fromEntries(
      options.map((option) => [
        option,
        string(compositions[option] ?? "", 500),
      ]),
    );
  } else {
    const prices = isRecord(raw.prices) ? raw.prices : {};
    product.prices = Object.fromEntries(
      options.map((option) => [option, cents(prices[option]) / 100]),
    );
  }
  const weights = isRecord(raw.weightLabels) ? raw.weightLabels : {};
  product.weightLabels = Object.fromEntries(
    (product.peopleOptions ?? options).map((key) => [
      key,
      string(weights[String(key)] ?? "", 100),
    ]),
  );
  return product;
}
async function writeProduct(
  tx: VoucherTransaction,
  product: Product,
  position: number,
) {
  const {
    prices,
    pricesByPeople,
    unavailableOptions,
    unavailablePeople,
    ...data
  } = product;
  await tx
    .insert(catalogProducts)
    .values({ id: product.id, data, position })
    .onConflictDoUpdate({ target: catalogProducts.id, set: { data } });
  await tx
    .delete(catalogVariants)
    .where(eq(catalogVariants.productId, product.id));
  await tx.insert(catalogVariants).values(
    product.options.flatMap((option) =>
      (product.peopleOptions ?? [0]).map((people) => ({
        productId: product.id,
        option,
        people,
        priceCents: cents(
          pricesByPeople ? pricesByPeople[option]?.[people] : prices?.[option],
        ),
        available:
          !unavailableOptions?.includes(option) &&
          !unavailablePeople?.[option]?.includes(people),
      })),
    ),
  );
}
export async function ensureCatalog(db: Database, explicit = false) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended('catalog/bootstrap',0))`,
    );
    if (
      (await tx.select().from(catalogState).where(eq(catalogState.id, 1)))
        .length
    )
      return;
    if (
      (appEnvironment() === "production" || appEnvironment() === "demo") &&
      !explicit
    )
      throw new Error(
        "Initialisez le catalogue avec db:seed-catalog avant de démarrer en production.",
      );
    for (const [position, product] of seedProducts.entries())
      await writeProduct(
        tx,
        { ...product, active: true, available: true },
        position,
      );
    for (const [position, extra] of seedExtras.entries())
      await tx.insert(catalogExtras).values({
        ...extra,
        priceCents: extra.price === undefined ? null : cents(extra.price),
        position,
      });
    await tx.insert(catalogState).values({ id: 1, revision: 1 });
  });
}
export async function readCatalog(
  tx: VoucherTransaction,
  lock = false,
): Promise<CatalogSnapshot> {
  const query = tx.select().from(catalogState).where(eq(catalogState.id, 1));
  const [state] = lock ? await query.for("share") : await query;
  if (!state) throw new Error("Catalogue non initialisé.");
  const saved = await tx
    .select()
    .from(catalogProducts)
    .orderBy(asc(catalogProducts.position), asc(catalogProducts.id));
  const variants = await tx.select().from(catalogVariants);
  const products = saved.map((row) => {
    const product: Product = { ...row.data };
    const rows = variants.filter((v) => v.productId === row.id);
    if (product.peopleOptions) {
      product.pricesByPeople = Object.fromEntries(
        product.options.map((option) => [
          option,
          Object.fromEntries(
            rows
              .filter((v) => v.option === option)
              .map((v) => [v.people, v.priceCents / 100]),
          ),
        ]),
      );
      product.unavailablePeople = Object.fromEntries(
        product.options.map((option) => [
          option,
          rows
            .filter((v) => v.option === option && !v.available)
            .map((v) => v.people),
        ]),
      );
      product.unavailableOptions = product.options.filter((option) =>
        rows.filter((v) => v.option === option).every((v) => !v.available),
      );
    } else {
      product.prices = Object.fromEntries(
        rows.map((v) => [v.option, v.priceCents / 100]),
      );
      product.unavailableOptions = rows
        .filter((v) => !v.available)
        .map((v) => v.option);
    }
    return product;
  });
  const extras = (
    await tx
      .select()
      .from(catalogExtras)
      .orderBy(asc(catalogExtras.position), asc(catalogExtras.id))
  ).map((row) => {
    const bound = row.productId
      ? products.find((p) => p.id === row.productId)
      : undefined;
    const available =
      row.available &&
      (!row.productId ||
        Boolean(
          bound &&
          bound.active !== false &&
          bound.available !== false &&
          !bound.unavailableOptions?.includes(bound.options[0]),
        ));
    return {
      id: row.id,
      label: row.label,
      detail: row.detail,
      compatibleProducts: row.compatibleProducts,
      available,
      enabled: row.available,
      ...(row.productId ? { productId: row.productId } : {}),
      ...(bound
        ? { price: bound.prices?.[bound.options[0]] }
        : row.priceCents !== null
          ? { price: row.priceCents / 100 }
          : {}),
    };
  });
  return { revision: state.revision, products, extras };
}
export function createCatalogService(db: Database) {
  return {
    read: () =>
      db.transaction((tx) => readCatalog(tx), {
        isolationLevel: "repeatable read",
        accessMode: "read only",
      }),
    async save(
      kind: "product" | "extra",
      id: string,
      body: unknown,
      actor: string,
    ) {
      slug(id);
      if (
        !isRecord(body) ||
        !requestId(body) ||
        !Number.isSafeInteger(body.revision)
      )
        throw new RequestError(
          400,
          "Actualisez le catalogue avant de modifier un produit.",
        );
      const fingerprint = createHash("sha256")
        .update(
          JSON.stringify({
            kind,
            id,
            data: body.data,
            revision: body.revision,
            create: body.create === true,
          }),
        )
        .digest("hex");
      return db.transaction(async (tx) => {
        const [state] = await tx
          .select()
          .from(catalogState)
          .where(eq(catalogState.id, 1))
          .for("update");
        const [previous] = await tx
          .select()
          .from(catalogChanges)
          .where(eq(catalogChanges.requestId, requestId(body)!));
        if (previous) {
          if (previous.fingerprint !== fingerprint)
            throw new RequestError(
              409,
              "Cette modification a déjà été enregistrée avec un autre contenu.",
            );
          return readCatalog(tx);
        }
        if (!state || state.revision !== body.revision)
          throw new RequestError(
            409,
            "Le catalogue a changé. Actualisez avant de réappliquer votre modification.",
          );
        const snapshot = await readCatalog(tx);
        if (kind === "product") {
          const product = parseProduct(id, body.data);
          const existing = snapshot.products.find((p) => p.id === id);
          if (body.create === true && existing)
            throw new RequestError(
              400,
              "Cette référence existe déjà. Choisissez une autre référence pour le nouveau produit.",
            );
          if (!existing && product.category === "fromages")
            throw new RequestError(
              400,
              "Les nouveaux produits sont proposés dans l’épicerie.",
            );
          if (
            existing &&
            !["plateau", "raclette", "fondue"].includes(id) &&
            (existing.options.some(
              (option) => !product.options.includes(option),
            ) ||
              existing.peopleOptions?.some(
                (count) => !product.peopleOptions?.includes(count),
              ))
          )
            throw new RequestError(
              400,
              "Conservez les formats existants : désactivez ceux qui ne sont plus proposés.",
            );
          if (
            product.plateauTypes?.some((type) =>
              type.extraIds.some(
                (id) =>
                  !snapshot.extras.some(
                    (extra) =>
                      extra.id === id &&
                      extra.compatibleProducts.includes("plateau"),
                  ),
              ),
            )
          )
            return fail(
              "Choisissez des accompagnements compatibles avec les plateaux.",
            );
          for (const image of product.photos ?? [product.image]) {
            if (
              uploadedImagePattern.test(image) &&
              !(
                await tx
                  .select({ digest: catalogImages.digest })
                  .from(catalogImages)
                  .where(eq(catalogImages.digest, image.split("/").at(-1)!))
              ).length
            )
              return fail("Cette photo importée n’est pas disponible.");
          }
          await writeProduct(tx, product, snapshot.products.length);
        } else {
          if (
            body.create === true &&
            snapshot.extras.some((extra) => extra.id === id)
          )
            throw new RequestError(
              400,
              "Cette référence d’accompagnement existe déjà.",
            );
          const raw = isRecord(body.data) ? body.data : {};
          if (
            typeof raw.available !== "boolean" ||
            !Array.isArray(raw.compatibleProducts) ||
            raw.compatibleProducts.some(
              (value) =>
                !["plateau", "raclette", "fondue"].includes(String(value)),
            )
          )
            return fail("Accompagnement invalide.");
          const productId = raw.productId ? slug(raw.productId) : null;
          if (
            productId &&
            !snapshot.products.some(
              (p) => p.id === productId && !p.peopleOptions && !p.portionGrams,
            )
          )
            return fail("Liez cet accompagnement à un produit à prix simple.");
          const data = {
            id,
            label: string(raw.label, 120, true),
            detail: string(raw.detail, 300),
            productId,
            priceCents:
              productId || raw.price === undefined ? null : cents(raw.price),
            compatibleProducts: [
              ...new Set(raw.compatibleProducts),
            ] as string[],
            available: raw.available,
            position: snapshot.extras.length,
          };
          await tx
            .insert(catalogExtras)
            .values(data)
            .onConflictDoUpdate({
              target: catalogExtras.id,
              set: {
                ...data,
                position: snapshot.extras.findIndex((e) => e.id === id),
              },
            });
        }
        await tx
          .update(catalogState)
          .set({ revision: state.revision + 1, updatedAt: new Date() })
          .where(eq(catalogState.id, 1));
        await tx.insert(catalogChanges).values({
          requestId: requestId(body)!,
          fingerprint,
          actor,
          entity: `${kind}/${id}`,
          revision: state.revision + 1,
        });
        return readCatalog(tx);
      });
    },
    async upload(bytes: Buffer) {
      const mime = validateCatalogImage(bytes);
      const digest = createHash("sha256").update(bytes).digest("hex");
      await db
        .insert(catalogImages)
        .values({ digest, bytes, mime })
        .onConflictDoNothing();
      return { url: `/api/catalog/images/${digest}` };
    },
    async image(digest: string) {
      return /^[a-f0-9]{64}$/.test(digest)
        ? (
            await db
              .select()
              .from(catalogImages)
              .where(eq(catalogImages.digest, digest))
          )[0]
        : undefined;
    },
  };
}
