// One optimized frontend artifact is shared by demo and production.
// Runtime capabilities come from /api/runtime, never from bundled server secrets.
process.env.NODE_ENV = "production";
const { build } = await import("vite");
await build({ mode: "production" });

export {};
