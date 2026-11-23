import { and, eq, gt } from "drizzle-orm";
import { fromNodeHeaders } from "better-auth/node";
import type { IncomingHttpHeaders } from "node:http";
import type { createDatabase } from "../db/client.ts";
import type { ShopAuth } from "./config.ts";
import { user, session } from "./schema.ts";

export async function shopIdentity(
  auth: ShopAuth,
  db: ReturnType<typeof createDatabase>["db"],
  headers: IncomingHttpHeaders,
) {
  const current = await auth.api.getSession({
    headers: fromNodeHeaders(headers),
  });
  if (!current) return null;
  // Fresh authoritative rows: permission/session revocation is effective immediately.
  const [row] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      access: user.shopAccess,
      enabled: user.twoFactorEnabled,
      verified: session.shopVerified,
    })
    .from(session)
    .innerJoin(user, eq(user.id, session.userId))
    .where(
      and(
        eq(session.id, current.session.id),
        gt(session.expiresAt, new Date()),
      ),
    );
  return row?.access
    ? {
        id: row.id,
        name: row.name,
        email: row.email,
        ready: Boolean(row.enabled && row.verified),
        setupRequired: !row.enabled,
      }
    : null;
}
