import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { provisionShopUser } from "../../server/auth/provision.ts";

export function authBrowser(base) {
  const cookies = new Map();
  return {
    headers: () => ({
      Cookie: [...cookies].map(([key, value]) => `${key}=${value}`).join("; "),
    }),
    async post(endpoint, body = {}) {
      const response = await fetch(base + "/api/auth/" + endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: base,
          ...this.headers(),
        },
        body: JSON.stringify(body),
      });
      for (const value of response.headers.getSetCookie()) {
        const [pair] = value.split(";");
        const at = pair.indexOf("=");
        if (pair.slice(at + 1))
          cookies.set(pair.slice(0, at), pair.slice(at + 1));
        else cookies.delete(pair.slice(0, at));
      }
      return { response, data: await response.json() };
    },
  };
}
// Independent RFC 6238 implementation, rather than reusing the verifier under test.
export async function totp(uri) {
  const { createHmac } = await import("node:crypto");
  const encoded = new URL(uri).searchParams.get("secret").replace(/=+$/, "");
  let bits = "";
  for (const char of encoded.toUpperCase())
    bits += "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
      .indexOf(char)
      .toString(2)
      .padStart(5, "0");
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(parseInt(bits.slice(i, i + 8), 2));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", Buffer.from(bytes)).update(counter).digest();
  const offset = hash[hash.length - 1] & 15;
  return ((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
export async function loginShop(base, db) {
  const email = `shop-${randomUUID()}@example.test`;
  const password = randomUUID() + "Safe!";
  await provisionShopUser(db, { email, password, name: "Boutique test" });
  const client = authBrowser(base);
  assert.equal(
    (await client.post("sign-in/email", { email, password })).response.status,
    200,
  );
  const setup = await client.post("two-factor/enable", { password });
  assert.equal(setup.response.status, 200);
  assert.equal(
    (
      await client.post("two-factor/verify-totp", {
        code: await totp(setup.data.totpURI),
      })
    ).response.status,
    200,
  );
  return {
    ...client,
    email,
    password,
    uri: setup.data.totpURI,
    backupCodes: setup.data.backupCodes,
  };
}
