import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, writeFile, rm, readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import {
  appEnvironment,
  runtimeConfig,
  emailSettings,
  checkoutMode,
  privateDataSecret,
} from "../server/config/environment.ts";
import { resetPasswordSender } from "../server/auth/recovery.ts";
import { validateOrder } from "../server/validation.ts";
const root = fileURLToPath(new URL("..", import.meta.url));
const production = {
  APP_ENV: "production",
  NODE_ENV: "production",
  DATABASE_URL: "postgresql://localhost/fromagerie_production",
  BETTER_AUTH_URL: "https://fromagerie.example",
  BETTER_AUTH_SECRET: "auth-key-".repeat(8),
  PRIVATE_DATA_SECRET: "private-key-".repeat(8),
};
test("Environnements : production et démo compilée distinctes, configuration incohérente refusée", () => {
  assert.equal(appEnvironment({}), "development");
  assert.throws(() => appEnvironment({ NODE_ENV: "production" }), /APP_ENV/);
  assert.throws(() => appEnvironment({ APP_ENV: "staging" }), /APP_ENV/);
  assert.throws(() => appEnvironment({ NODE_ENV: "prod" }), /NODE_ENV/);
  assert.throws(
    () => runtimeConfig({ ...production, APP_ENV: "development" }),
    /développement/,
  );
  assert.throws(() => runtimeConfig(production, true), /Vite/);
  assert.throws(
    () => runtimeConfig({ ...production, DATABASE_URL: "" }),
    /DATABASE_URL/,
  );
  assert.throws(
    () =>
      runtimeConfig({
        ...production,
        PRIVATE_DATA_SECRET: production.BETTER_AUTH_SECRET,
      }),
    /distinct/,
  );
  assert.throws(
    () =>
      runtimeConfig({
        ...production,
        BETTER_AUTH_URL: "http://localhost:5173",
      }),
    /HTTPS/,
  );
  assert.throws(
    () => runtimeConfig({ ...production, PAYMENT_MODE: "simulation" }),
    /simulées/,
  );
  assert.throws(
    () => runtimeConfig({ ...production, PAYMENT_MODE: "stripe" }),
    /Aucun prestataire/,
  );
  assert.throws(() => runtimeConfig({ ...production, PORT: "-1" }), /PORT/);
  const prod = runtimeConfig(production);
  assert.equal(prod.paymentMode, "disabled");
  assert.equal(prod.host, "0.0.0.0");
  const demo = runtimeConfig({
    ...production,
    APP_ENV: "demo",
    BETTER_AUTH_URL: "http://localhost:5173",
  });
  assert.equal(demo.paymentMode, "simulation");
  assert.throws(
    () => runtimeConfig({ ...production, APP_ENV: "demo", DATABASE_URL: "" }),
    /DATABASE_URL/,
  );
  assert.throws(
    () =>
      runtimeConfig({
        APP_ENV: "test",
        NODE_ENV: "test",
        DATABASE_URL: "postgresql://localhost/fromagerie_production",
      }),
    /tests exigent/,
  );
  assert.equal(
    privateDataSecret({ BETTER_AUTH_SECRET: "local-".repeat(8) }),
    "local-".repeat(8),
  );
});
test("E-mails : disabled couvre aussi les mots de passe ; sandbox redirige tous les destinataires", async () => {
  const credentials = {
    BREVO_API_KEY: "fake",
    BREVO_SENDER_EMAIL: "sender@example.test",
    SHOP_NOTIFICATION_EMAIL: "shop@example.test",
    EMAIL_TEST_RECIPIENT: "test@example.test",
  };
  assert.equal(emailSettings(credentials), undefined);
  assert.throws(
    () => emailSettings({ ...credentials, EMAIL_DELIVERY_MODE: "live" }),
    /réservés/,
  );
  assert.throws(
    () =>
      emailSettings({
        ...production,
        ...credentials,
        EMAIL_DELIVERY_MODE: "sandbox",
      }),
    /sandbox/,
  );
  assert.throws(
    () =>
      emailSettings({
        ...credentials,
        APP_ENV: "test",
        NODE_ENV: "test",
        EMAIL_DELIVERY_MODE: "sandbox",
      }),
    /tests/,
  );
  let sent;
  const sandbox = emailSettings({
    ...credentials,
    EMAIL_DELIVERY_MODE: "sandbox",
  });
  await resetPasswordSender(sandbox, async (_url, options) => {
    sent = JSON.parse(options.body);
    return new Response("{}", { status: 201 });
  })({
    user: { email: "real@example.test", name: "Boutique" },
    url: "https://example.test/reset/secret",
  });
  assert.equal(sent.to[0].email, credentials.EMAIL_TEST_RECIPIENT);
  assert.match(sent.subject, /DÉMO/);
  const oldKey = process.env.BREVO_API_KEY;
  process.env.BREVO_API_KEY = "present-but-disabled";
  try {
    assert.equal(resetPasswordSender(), undefined);
  } finally {
    if (oldKey === undefined) delete process.env.BREVO_API_KEY;
    else process.env.BREVO_API_KEY = oldKey;
  }
});
test("Production : la simulation est refusée même en appel direct à la validation", () => {
  const before = { ...process.env };
  try {
    Object.assign(process.env, production);
    delete process.env.PAYMENT_MODE;
    assert.equal(checkoutMode(), "disabled");
    assert.equal(validateOrder({}).ok, false);
    assert.match(validateOrder({}).message, /indisponible/);
  } finally {
    for (const key of Object.keys(process.env))
      if (!(key in before)) delete process.env[key];
    Object.assign(process.env, before);
  }
});
test("Fichiers d’environnement : la production ne lit pas le .env de développement", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "fromagerie-environment-"));
  const loader = createRequire(import.meta.url).resolve("tsx");
  const script = new URL("../scripts/environment.ts", import.meta.url).href;
  try {
    await writeFile(
      path.join(dir, ".env"),
      "LOCAL_CANARY=developer-only\nAPP_ENV=development\n",
    );
    const env = { ...process.env };
    delete env.APP_ENV;
    delete env.NODE_ENV;
    delete env.LOCAL_CANARY;
    const result = spawnSync(
      process.execPath,
      [
        "--import",
        loader,
        "--input-type=module",
        "-e",
        `const {loadEnvironment}=await import(${JSON.stringify(script)});loadEnvironment("production");console.log(JSON.stringify({ mode:process.env.APP_ENV,node:process.env.NODE_ENV,canary:process.env.LOCAL_CANARY??null }));`,
      ],
      { cwd: dir, env, encoding: "utf8" },
    );
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      mode: "production",
      node: "production",
      canary: null,
    });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
test("Architecture : le serveur et le métier partagé ne dépendent plus des composants front", async () => {
  for (const folder of ["server", "shared"]) {
    const files = await readdir(path.join(root, folder), { recursive: true });
    for (const file of files.filter((f) => f.endsWith(".ts"))) {
      const absolute = path.join(root, folder, file),
        source = await readFile(absolute, "utf8");
      for (const match of source.matchAll(
        /(?:from\s*|import\s*\()["']([^"']+)["']/g,
      )) {
        if (!match[1].startsWith(".")) continue;
        const target = path.resolve(path.dirname(absolute), match[1]);
        assert.ok(
          !target.startsWith(path.join(root, "src") + path.sep),
          `${folder}/${file} dépend du front`,
        );
      }
    }
  }
});
