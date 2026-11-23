// Keep this key independent from session signing when deploying real customer data.
export function privateDataSecret() {
  const key =
    process.env.PRIVATE_DATA_SECRET ||
    (process.env.NODE_ENV !== "production"
      ? process.env.BETTER_AUTH_SECRET
      : undefined);
  if (!key || key.length < 32)
    throw new Error(
      "PRIVATE_DATA_SECRET stable (32 caractères minimum) est requis pour les données privées.",
    );
  return key;
}
