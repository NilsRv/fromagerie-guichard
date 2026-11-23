export {
  validEmail,
  emailSettings as emailConfig,
} from "../config/environment.ts";
export type DeliveryConfig = NonNullable<
  ReturnType<typeof import("../config/environment.ts").emailSettings>
>;
