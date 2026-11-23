import { loadEnvironment } from "./environment.ts";
const mode = loadEnvironment(process.argv[2] ?? "");
if (mode === "development") process.argv.push("--dev");
await import("../server/index.ts");
