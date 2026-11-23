import { sql } from "drizzle-orm";
import {
  customType,
  boolean,
  pgTable,
  pgEnum,
  uuid,
  text,
  integer,
  timestamp,
  date,
  jsonb,
  check,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import type { DemoPayment, Customization } from "../../shared/domain/types.ts";

const instant = (name: string) => timestamp(name, { withTimezone: true });
export const orderState = pgEnum("order_state", [
  "awaiting_payment",
  "accepted",
  "preparing",
  "ready",
  "collected",
  "cancelled",
  "expired",
]);
export const voucherState = pgEnum("voucher_state", [
  "active",
  "blocked",
  "expired",
]);
export const voucherEntryKind = pgEnum("voucher_entry_kind", [
  "issued",
  "reserved",
  "released",
  "consumed",
  "restored",
]);

// Historical snapshots: catalogue and customer changes never rewrite an order.
export const orders = pgTable(
  "orders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    requestId: uuid("request_id").notNull().unique(),
    requestFingerprint: text("request_fingerprint").notNull(),
    reference: text("reference").notNull().unique(),
    state: orderState("state").notNull().default("awaiting_payment"),
    customerName: text("customer_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    billingAddress: jsonb("billing_address").$type<Record<string, string>>(),
    pickupDate: date("pickup_date").notNull(),
    pickupPeriod: text("pickup_period").notNull(),
    pickupStartsAt: instant("pickup_starts_at").notNull(),
    pickupEndsAt: instant("pickup_ends_at").notNull(),
    note: text("note").notNull().default(""),
    currency: text("currency").notNull().default("EUR"),
    subtotalCents: integer("subtotal_cents").notNull(),
    discountCents: integer("discount_cents").notNull().default(0),
    totalCents: integer("total_cents").notNull(),
    payment: jsonb("payment").$type<DemoPayment>(),
    consent: boolean("consent").notNull().default(false),
    termsVersion: text("terms_version").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "orders_amounts",
      sql`${t.subtotalCents} >= 0 AND ${t.discountCents} >= 0 AND ${t.discountCents} <= ${t.subtotalCents} AND ${t.totalCents} = ${t.subtotalCents} - ${t.discountCents}`,
    ),
    check("orders_currency", sql`${t.currency} = 'EUR'`),
    check(
      "orders_pickup_period",
      sql`${t.pickupPeriod} IN ('morning', 'afternoon')`,
    ),
    check("orders_pickup_times", sql`${t.pickupEndsAt} > ${t.pickupStartsAt}`),
    index("orders_created_at_idx").on(t.createdAt),
    index("orders_pickup_idx").on(t.pickupDate, t.pickupPeriod),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    productId: text("product_id").notNull(),
    name: text("name").notNull(),
    option: text("option").notNull(),
    quantity: integer("quantity").notNull(),
    unitPriceCents: integer("unit_price_cents").notNull(),
    customization: jsonb("customization")
      .$type<Customization>()
      .notNull()
      .default({ extras: [], comment: "" }),
    supplementToConfirm: boolean("supplement_to_confirm")
      .notNull()
      .default(false),
  },
  (t) => [
    uniqueIndex("order_items_position_idx").on(t.orderId, t.position),
    check(
      "order_items_values",
      sql`${t.position} >= 0 AND ${t.quantity} > 0 AND ${t.unitPriceCents} >= 0`,
    ),
  ],
);

export const vouchers = pgTable(
  "vouchers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codeHash: text("code_hash").notNull().unique(),
    initialCents: integer("initial_cents").notNull(),
    availableCents: integer("available_cents").notNull(),
    reservedCents: integer("reserved_cents").notNull().default(0),
    currency: text("currency").notNull().default("EUR"),
    state: voucherState("state").notNull().default("active"),
    issuedAt: instant("issued_at").notNull().defaultNow(),
    expiresAt: instant("expires_at").notNull(),
  },
  (t) => [
    check(
      "vouchers_amounts",
      sql`${t.initialCents} > 0 AND ${t.availableCents} >= 0 AND ${t.reservedCents} >= 0 AND ${t.availableCents} + ${t.reservedCents} <= ${t.initialCents}`,
    ),
    check("vouchers_currency", sql`${t.currency} = 'EUR'`),
    check("vouchers_expiration", sql`${t.expiresAt} > ${t.issuedAt}`),
  ],
);

export const voucherEntries = pgTable(
  "voucher_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    voucherId: uuid("voucher_id")
      .notNull()
      .references(() => vouchers.id, { onDelete: "restrict" }),
    orderId: uuid("order_id").references(() => orders.id, {
      onDelete: "restrict",
    }),
    operationKey: text("operation_key").notNull().unique(),
    kind: voucherEntryKind("kind").notNull(),
    amountCents: integer("amount_cents").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("voucher_entries_amount", sql`${t.amountCents} > 0`),
    index("voucher_entries_voucher_idx").on(t.voucherId),
  ],
);

// Closure applies to new reservations; accepted orders retain their copied slot.
export const pickupClosures = pgTable(
  "pickup_closures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date").notNull(),
    period: text("period").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("pickup_closures_date_period_idx").on(t.date, t.period),
    check(
      "pickup_closures_period",
      sql`${t.period} IN ('morning', 'afternoon')`,
    ),
  ],
);

// Transactional outbox: provider acceptance is distinct from delivery to a mailbox.
export const emailState = pgEnum("email_state", [
  "queued",
  "processing",
  "submitted",
  "failed",
  "unknown",
  "skipped",
]);
export const emailDeliveries = pgTable(
  "email_deliveries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    operationKey: text("operation_key").notNull().unique(),
    event: text("event")
      .$type<import("../email/types.ts").EmailEvent>()
      .notNull(),
    recipient: text("recipient"),
    simulation: boolean("simulation").notNull(),
    sealedContent: text("sealed_content"),
    sealedRequest: text("sealed_request"),
    content: jsonb("content")
      .$type<import("../email/types.ts").EmailContent>()
      .notNull(),
    state: emailState("state").notNull().default("queued"),
    uncertain: boolean("uncertain").notNull().default(false),
    attempts: integer("attempts").notNull().default(0),
    availableAt: instant("available_at").notNull().defaultNow(),
    leaseToken: uuid("lease_token"),
    leaseUntil: instant("lease_until"),
    providerKey: uuid("provider_key").notNull().defaultRandom(),
    request: jsonb("request").$type<import("../email/types.ts").BrevoMessage>(),
    firstAttemptAt: instant("first_attempt_at"),
    providerMessageId: text("provider_message_id"),
    lastError: text("last_error"),
    createdAt: instant("created_at").notNull().defaultNow(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("email_deliveries_pending_idx").on(t.state, t.availableAt),
    index("email_deliveries_order_idx").on(t.orderId),
    check("email_deliveries_attempts", sql`${t.attempts} >= 0`),
    check(
      "email_deliveries_event",
      sql`${t.event} IN ('accepted_customer', 'accepted_shop', 'ready', 'cancelled', 'shortage_choice', 'shortage_voucher', 'shortage_refund')`,
    ),
    check(
      "email_deliveries_lease",
      sql`(${t.state} = 'processing') = (${t.leaseToken} IS NOT NULL AND ${t.leaseUntil} IS NOT NULL)`,
    ),
  ],
);

export const shortageCases = pgTable(
  "shortage_cases",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    requestId: uuid("request_id").notNull().unique(),
    fingerprint: text("fingerprint").notNull(),
    items: jsonb("items")
      .$type<import("../../shared/domain/shortages.ts").MissingLine[]>()
      .notNull(),
    amountCents: integer("amount_cents").notNull(),
    reason: text("reason").notNull(),
    state: text("state")
      .$type<import("../../shared/domain/shortages.ts").ShortageState>()
      .notNull()
      .default("awaiting_choice"),
    choice: text("choice").$type<"voucher" | "refund">(),
    simulation: boolean("simulation").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    tokenVersion: integer("token_version").notNull().default(1),
    expiresAt: instant("expires_at").notNull(),
    decidedAt: instant("decided_at"),
    voucherId: uuid("voucher_id").references(() => vouchers.id, {
      onDelete: "restrict",
    }),
    cardCents: integer("card_cents").notNull().default(0),
    restoredCents: integer("restored_cents").notNull().default(0),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    index("shortage_cases_order_idx").on(t.orderId),
    check(
      "shortage_cases_amounts",
      sql`${t.amountCents} > 0 AND ${t.cardCents} >= 0 AND ${t.restoredCents} >= 0 AND ${t.cardCents} + ${t.restoredCents} <= ${t.amountCents}`,
    ),
    check(
      "shortage_cases_state",
      sql`${t.state} IN ('awaiting_choice','resolved','needs_review','refund_pending')`,
    ),
    check(
      "shortage_cases_choice",
      sql`${t.choice} IS NULL OR ${t.choice} IN ('voucher','refund')`,
    ),
  ],
);
export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: uuid("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "restrict" }),
    shortageId: uuid("shortage_id")
      .notNull()
      .unique()
      .references(() => shortageCases.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    cardCents: integer("card_cents").notNull(),
    voucherCents: integer("voucher_cents").notNull(),
    state: text("state")
      .$type<"simulated" | "pending" | "needs_review">()
      .notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "refunds_amounts",
      sql`${t.amountCents} > 0 AND ${t.cardCents} >= 0 AND ${t.voucherCents} >= 0 AND ${t.cardCents} + ${t.voucherCents} = ${t.amountCents}`,
    ),
  ],
);
export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actor: text("actor").notNull(),
  action: text("action").notNull(),
  shortageId: uuid("shortage_id")
    .notNull()
    .references(() => shortageCases.id, { onDelete: "restrict" }),
  createdAt: instant("created_at").notNull().defaultNow(),
});

// One lock/revision serializes catalogue edits against order pricing snapshots.
export const catalogState = pgTable(
  "catalog_state",
  {
    id: integer("id").primaryKey(),
    revision: integer("revision").notNull().default(1),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("catalog_state_singleton", sql`${t.id} = 1 AND ${t.revision} > 0`),
  ],
);
export const catalogProducts = pgTable("catalog_products", {
  id: text("id").primaryKey(),
  data: jsonb("data")
    .$type<
      Omit<
        import("../../shared/domain/types.ts").Product,
        "prices" | "pricesByPeople" | "unavailableOptions" | "unavailablePeople"
      >
    >()
    .notNull(),
  position: integer("position").notNull(),
});
export const catalogVariants = pgTable(
  "catalog_variants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: text("product_id")
      .notNull()
      .references(() => catalogProducts.id, { onDelete: "restrict" }),
    option: text("option").notNull(),
    people: integer("people").notNull().default(0),
    priceCents: integer("price_cents").notNull(),
    available: boolean("available").notNull().default(true),
  },
  (t) => [
    uniqueIndex("catalog_variant_option_idx").on(
      t.productId,
      t.option,
      t.people,
    ),
    check(
      "catalog_variant_values",
      sql`${t.priceCents} >= 0 AND ${t.priceCents} <= 1000000 AND ${t.people} >= 0 AND ${t.people} <= 50`,
    ),
  ],
);
export const catalogExtras = pgTable(
  "catalog_extras",
  {
    id: text("id").primaryKey(),
    label: text("label").notNull(),
    detail: text("detail").notNull(),
    priceCents: integer("price_cents"),
    productId: text("product_id").references(() => catalogProducts.id, {
      onDelete: "restrict",
    }),
    compatibleProducts: jsonb("compatible_products")
      .$type<string[]>()
      .notNull(),
    available: boolean("available").notNull().default(true),
    position: integer("position").notNull(),
  },
  (t) => [
    check(
      "catalog_extra_price",
      sql`${t.priceCents} IS NULL OR (${t.priceCents} >= 0 AND ${t.priceCents} <= 1000000)`,
    ),
  ],
);

const imageBytes = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});
export const catalogImages = pgTable("catalog_images", {
  digest: text("digest").primaryKey(),
  bytes: imageBytes("bytes").notNull(),
  mime: text("mime").notNull().default("image/webp"),
  createdAt: instant("created_at").notNull().defaultNow(),
});
export const catalogChanges = pgTable("catalog_changes", {
  requestId: uuid("request_id").primaryKey(),
  fingerprint: text("fingerprint").notNull(),
  actor: text("actor").notNull(),
  entity: text("entity").notNull(),
  revision: integer("revision").notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
});

// Private voucher material is encrypted; public promotions have immutable codes.
export const voucherDetails = pgTable("voucher_details", {
  voucherId: uuid("voucher_id")
    .primaryKey()
    .references(() => vouchers.id, { onDelete: "restrict" }),
  label: text("label").notNull(),
  suffix: text("suffix").notNull(),
  sealedCode: text("sealed_code").notNull(),
  actor: text("actor").notNull(),
  fingerprint: text("fingerprint").notNull(),
});
export const promotions = pgTable(
  "promotions",
  {
    id: uuid("id").primaryKey(),
    code: text("code").notNull().unique(),
    codeHash: text("code_hash").notNull().unique(),
    label: text("label").notNull(),
    kind: text("kind").$type<"percent" | "fixed">().notNull(),
    value: integer("value").notNull(),
    minimumCents: integer("minimum_cents").notNull().default(0),
    startsAt: instant("starts_at").notNull(),
    expiresAt: instant("expires_at").notNull(),
    maxUses: integer("max_uses"),
    enabled: boolean("enabled").notNull().default(true),
    revision: integer("revision").notNull().default(1),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    check(
      "promotions_values",
      sql`${t.kind} IN ('fixed','percent') AND ${t.value} > 0 AND (${t.kind} != 'percent' OR ${t.value} <= 100) AND ${t.minimumCents} >= 0 AND (${t.maxUses} IS NULL OR ${t.maxUses} > 0) AND ${t.expiresAt} > ${t.startsAt} AND ${t.revision} > 0`,
    ),
  ],
);
export const promotionUses = pgTable(
  "promotion_uses",
  {
    orderId: uuid("order_id")
      .primaryKey()
      .references(() => orders.id, { onDelete: "restrict" }),
    promotionId: uuid("promotion_id")
      .notNull()
      .references(() => promotions.id, { onDelete: "restrict" }),
    discountCents: integer("discount_cents").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("promotion_uses_amount", sql`${t.discountCents} > 0`),
    index("promotion_uses_promotion_idx").on(t.promotionId),
  ],
);
export const benefitChanges = pgTable("benefit_changes", {
  requestId: uuid("request_id").primaryKey(),
  entityId: uuid("entity_id").notNull(),
  action: text("action").notNull(),
  fingerprint: text("fingerprint").notNull(),
  actor: text("actor").notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
});

export const applicationEnvironment = pgTable(
  "application_environment",
  {
    id: integer("id").primaryKey().default(1),
    environment: text("environment")
      .$type<import("../config/environment.ts").AppEnvironment>()
      .notNull(),
    boundAt: instant("bound_at").notNull().defaultNow(),
  },
  (t) => [
    check("application_environment_singleton", sql`${t.id} = 1`),
    check(
      "application_environment_mode",
      sql`${t.environment} IN ('development', 'demo', 'production', 'test')`,
    ),
  ],
);
