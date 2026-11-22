export function normalizeBillingAddress(raw, customerName) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const limits = {
    address: [2, 200],
    line2: [0, 200],
    postalCode: [2, 12],
    city: [2, 100],
    country: [2, 80],
  };
  const address = { name: customerName.trim() };
  for (const [key, [min, max]] of Object.entries(limits)) {
    const value = key === "line2" && raw[key] === undefined ? "" : raw[key];
    if (
      typeof value !== "string" ||
      value.trim().length < min ||
      value.length > max
    )
      return null;
    address[key] = value.trim();
  }
  if (!/^[\p{L}\d -]+$/u.test(address.postalCode)) return null;
  if (
    /^(france|fr)$/i.test(address.country) &&
    !/^\d{5}$/.test(address.postalCode)
  )
    return null;
  return address;
}
