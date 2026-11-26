import assert from "node:assert/strict";
import { test } from "node:test";
import { serveNetlifyRequest } from "../server/http/netlify.ts";

test("Netlify HTTP: corps, paramètres répétés et cookies de session conservés", async () => {
  const response = await serveNetlifyRequest(
    new Request("https://demo.example/api/auth/sign-in/email?item=a&item=b", {
      method: "POST",
      headers: { "content-type": "application/json", cookie: "session=old" },
      body: JSON.stringify({ email: "test@example.test" }),
    }),
    { ip: "192.0.2.10" },
    async (event) => {
      assert.equal(event.headers.host, "demo.example");
      assert.equal(event.headers.cookie, "session=old");
      assert.equal(event.requestContext.identity.sourceIp, "192.0.2.10");
      assert.deepEqual(event.multiValueQueryStringParameters.item, ["a", "b"]);
      assert.deepEqual(
        JSON.parse(Buffer.from(event.body, "base64").toString()),
        { email: "test@example.test" },
      );
      return {
        statusCode: 200,
        headers: {
          "content-type": "application/json",
          "set-cookie": "do-not-duplicate",
        },
        multiValueHeaders: {
          "set-cookie": ["session=new; HttpOnly", "factor=ready; HttpOnly"],
        },
        body: '{"ok":true}',
      };
    },
  );
  assert.deepEqual(await response.json(), { ok: true });
  assert.deepEqual(response.headers.getSetCookie(), [
    "session=new; HttpOnly",
    "factor=ready; HttpOnly",
  ]);
});
test("Netlify HTTP: photos binaires et réponses sans corps conservées", async () => {
  const bytes = Buffer.from([0, 255, 16, 128]);
  const image = await serveNetlifyRequest(
    new Request("https://demo.example/api/catalog/images/test"),
    {},
    async () => ({
      statusCode: 200,
      headers: { "content-type": "image/webp" },
      body: bytes.toString("base64"),
      isBase64Encoded: true,
    }),
  );
  assert.deepEqual(Buffer.from(await image.arrayBuffer()), bytes);
  const empty = await serveNetlifyRequest(
    new Request("https://demo.example/api/catalog"),
    {},
    async () => ({ statusCode: 304, body: "" }),
  );
  assert.equal(empty.status, 304);
  assert.equal(await empty.text(), "");
});
