import { runtimeConfig } from "./config/environment.ts";
import path from "node:path";
import { createOrderStore } from "./storage/index.ts";
const config = runtimeConfig();
const store = await createOrderStore(path.resolve(config.dataDir));
try {
  console.table(
    (await store.list()).map(
      ({ reference, name, phone, email, date, slot, status }) => ({
        reference,
        name,
        phone,
        email,
        date,
        slot,
        status,
      }),
    ),
  );
} finally {
  await store.close();
}
