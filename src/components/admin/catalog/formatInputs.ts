// Existing catalogue labels stay readable while the editor only handles numbers.
export function indicativePeople(label: string) {
  const match = label
    .trim()
    .match(/^(\d+)(?:\s*(?:\/|à|-)\s*(\d*))?(?:\s+personnes?)?$/i);
  return match ? match[1] + (match[2] !== undefined ? "/" + match[2] : "") : "";
}
export function indicativeGrams(label = "") {
  const match = label
    .trim()
    .match(/^(?:environ\s+)?(\d+(?:[.,]\d+)?)\s*(kg|g)?$/i);
  if (!match) return "";
  const grams =
    Number(match[1].replace(",", ".")) *
    (match[2]?.toLowerCase() === "kg" ? 1000 : 1);
  return Number.isSafeInteger(grams) ? String(grams) : "";
}
export const peopleInput = (value: string) => {
  const [first, ...rest] = value.replace(/[^0-9/]/g, "").split("/");
  return first + (rest.length ? "/" + rest.join("") : "");
};
export const decimalInput = (value: string) => {
  const [whole, ...fractions] = value
    .replace(/[^0-9.,]/g, "")
    .replaceAll(",", ".")
    .split(".");
  return whole + (fractions.length ? "." + fractions.join("").slice(0, 2) : "");
};
