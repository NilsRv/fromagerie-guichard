import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { execFile } from "node:child_process";
const exec = promisify(execFile);

test("Netlify: le package réel démarre en ESM sans require(Better Auth)", async () => {
  assert.ok(
    process.env.NETLIFY_PACKAGER_ROOT,
    "NETLIFY_PACKAGER_ROOT doit pointer vers l’installation isolée du packager Netlify.",
  );
  const { zipFunctions } = await import(
    pathToFileURL(
      resolve(
        process.env.NETLIFY_PACKAGER_ROOT,
        "node_modules/@netlify/zip-it-and-ship-it/dist/main.js",
      ),
    )
  );
  const output = await mkdtemp(join(tmpdir(), "guichard-netlify-bundle-"));
  try {
    const functions = await zipFunctions("netlify/functions", output, {
      archiveFormat: "none",
      basePath: process.cwd(),
      config: {
        "*": {
          nodeBundler: "esbuild",
          nodeVersion: "nodejs22.x",
          externalNodeModules: [
            "express",
            "pg",
            "better-auth",
            "drizzle-orm",
            "serverless-http",
          ],
        },
      },
    });
    assert.equal(functions.length, 1);
    const manifest = JSON.parse(
      await readFile(join(output, "manifest.json"), "utf8"),
    );
    assert.equal(
      manifest.functions[0].buildData.runtimeAPIVersion,
      2,
      "L’ancien export handler ramènerait le packaging CommonJS",
    );
    const entry = pathToFileURL(
      join(resolve(functions[0].path), "netlify/functions/api.mjs"),
    ).href;
    const { stdout } = await exec(
      process.execPath,
      [
        "--no-experimental-require-module",
        "--input-type=module",
        "-e",
        `
      const api = await import(${JSON.stringify(entry)});
      if(typeof api.default !== "function") throw new Error("Entrée ESM manquante");
      const response = await api.default(new Request("https://demo.example/api/runtime"), {ip:"127.0.0.1"});
      if(response.status !== 503) throw new Error("La configuration vide doit être refusée proprement");
      console.log("cold-start-esm-ok");
    `,
      ],
      {
        cwd: output,
        env: {
          ...process.env,
          NODE_ENV: "production",
          APP_ENV: "demo",
          DATABASE_URL: "",
          PAYMENT_MODE: "simulation",
          EMAIL_DELIVERY_MODE: "disabled",
        },
      },
    );
    assert.match(stdout, /cold-start-esm-ok/);
  } finally {
    await rm(output, { recursive: true, force: true });
  }
});
