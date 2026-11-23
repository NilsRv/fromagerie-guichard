import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createDatabase } from "./db/client.ts";
import { createOrderStore } from "./storage/index.ts";
import { createBenefitsService } from "./benefits/service.ts";
import { createCatalogService } from "./catalog/store.ts";
import { createShortageService } from "./shortages/service.ts";
import { createShopAuth } from "./auth/config.ts";
import * as authSchema from "./auth/schema.ts";
import { resetPasswordSender } from "./auth/recovery.ts";
import { createEmailQueue, startEmailProcessor } from "./email/queue.ts";
import type { runtimeConfig } from "./config/environment.ts";
export async function createServices(config: ReturnType<typeof runtimeConfig>) {
  const data = path.resolve(config.dataDir);
  const database = config.databaseURL
    ? createDatabase(config.databaseURL)
    : undefined;
  const store = await createOrderStore(data, database);
  try {
    const benefits = database ? createBenefitsService(database.db) : undefined;
    const catalog = database ? createCatalogService(database.db) : undefined;
    const shortages = database ? createShortageService(database.db) : undefined;
    const recoverySender = resetPasswordSender();
    const shopAuth = database
      ? createShopAuth(database.db, recoverySender)
      : undefined;
    if (database) {
      for (const table of Object.values(authSchema))
        await database.db.select().from(table).limit(0);
    }
    let token = config.adminToken;
    if (!database && !token) {
      try {
        token = (await readFile(path.join(data, "admin-token"), "utf8")).trim();
      } catch {
        token = randomBytes(24).toString("hex");
        await writeFile(path.join(data, "admin-token"), token, { mode: 0o600 });
      }
    }
    const deliveryConfig = config.email;
    const emailQueue = database
      ? createEmailQueue(database.db, deliveryConfig)
      : undefined;
    const emailProcessor =
      emailQueue && deliveryConfig
        ? startEmailProcessor(emailQueue)
        : undefined;
    return {
      config,
      database,
      store,
      benefits,
      catalog,
      shortages,
      shopAuth,
      recoverySender,
      token,
      emailQueue,
      emailProcessor,
    };
  } catch (error) {
    await store.close();
    throw error;
  }
}
export type Services = Awaited<ReturnType<typeof createServices>>;
