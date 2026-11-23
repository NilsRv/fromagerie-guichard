import { createFileStore } from "./files.ts";
import { createPostgresStore } from "./postgres.ts";

import type { createDatabase } from "../db/client.ts";

export function createOrderStore(
  data: string,
  connection?: ReturnType<typeof createDatabase>,
) {
  const url = process.env.DATABASE_URL;
  if (url) return createPostgresStore(url, connection);
  if (process.env.NODE_ENV === "production")
    throw new Error("DATABASE_URL est requis en production.");
  return createFileStore(data);
}
