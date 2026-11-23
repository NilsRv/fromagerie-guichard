import { fileURLToPath } from "node:url";
import path from "node:path";
import { createOrderStore } from "./storage/index.ts";
const root = fileURLToPath(new URL("..", import.meta.url));
const store = await createOrderStore(
  process.env.DATA_DIR || path.join(root, ".data"),
);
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
