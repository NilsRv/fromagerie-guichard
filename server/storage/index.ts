import { databaseURL } from "../config/environment.ts";
import { createFileStore } from "./files.ts";
import { createPostgresStore } from "./postgres.ts";

import type { createDatabase } from "../db/client.ts";

export function createOrderStore(
  data: string,
  connection?: ReturnType<typeof createDatabase>,
) {
  const url = databaseURL();
  if (url) return createPostgresStore(url, connection);
  return createFileStore(data);
}
