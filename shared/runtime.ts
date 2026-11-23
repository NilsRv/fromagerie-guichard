export type AppEnvironment = "development" | "demo" | "production" | "test";
export interface PublicRuntime {
  environment: AppEnvironment;
  checkoutEnabled: boolean;
}
