import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { eq, and } from "drizzle-orm";
import type { createDatabase } from "../db/client.ts";
import { user, account, session } from "./schema.ts";

export async function provisionShopUser(
  db: ReturnType<typeof createDatabase>["db"],
  input: { name: string; email: string; password: string },
  reset = false,
) {
  const email = input.email.trim().toLowerCase();
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 254 ||
    input.name.trim().length < 2 ||
    input.name.length > 100 ||
    input.password.length < 12 ||
    input.password.length > 128
  )
    throw new Error(
      "Nom, e-mail ou mot de passe invalide (12 à 128 caractères).",
    );
  const password = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(user)
      .where(eq(user.email, email))
      .for("update");
    if (existing) {
      if (!reset || !existing.shopAccess)
        throw new Error(
          "Ce compte existe déjà ou n’est pas un compte boutique.",
        );
      const updated = await tx
        .update(account)
        .set({ password, updatedAt: new Date() })
        .where(
          and(
            eq(account.userId, existing.id),
            eq(account.providerId, "credential"),
          ),
        )
        .returning();
      if (!updated.length)
        throw new Error("Compte sans identifiant de connexion.");
      await tx.delete(session).where(eq(session.userId, existing.id));
      return existing.id;
    }
    if (reset) throw new Error("Compte boutique introuvable.");
    const id = randomUUID();
    await tx.insert(user).values({
      id,
      name: input.name.trim(),
      email,
      emailVerified: true,
      shopAccess: true,
    });
    await tx.insert(account).values({
      id: randomUUID(),
      accountId: id,
      providerId: "credential",
      userId: id,
      password,
    });
    return id;
  });
}
