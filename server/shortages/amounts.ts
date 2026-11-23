// Integer cents, deterministic largest remainder allocation. Catalogue prices are never read here.
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (
    !Number.isSafeInteger(total) ||
    total < 0 ||
    weights.some((n) => !Number.isSafeInteger(n) || n < 0) ||
    !Number.isSafeInteger(sum) ||
    total > sum
  )
    throw new Error("Répartition invalide.");
  if (!sum) return weights.map(() => 0);
  const shares = weights.map((weight) =>
    Number((BigInt(total) * BigInt(weight)) / BigInt(sum)),
  );
  const ranking = weights
    .map((weight, index) => ({
      index,
      remainder: (BigInt(total) * BigInt(weight)) % BigInt(sum),
    }))
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.index - b.index
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  const left = total - shares.reduce((a, b) => a + b, 0);
  for (let i = 0; i < left; i++) shares[ranking[i].index]++;
  return shares;
}
export function missingAmount(
  netCents: number,
  quantity: number,
  previous: number,
  missing: number,
) {
  if (
    ![netCents, quantity, previous, missing].every(Number.isSafeInteger) ||
    netCents < 0 ||
    quantity <= 0 ||
    previous < 0 ||
    missing <= 0 ||
    previous + missing > quantity
  )
    throw new Error("Quantité manquante invalide.");
  return Number(
    (BigInt(netCents) * BigInt(previous + missing)) / BigInt(quantity) -
      (BigInt(netCents) * BigInt(previous)) / BigInt(quantity),
  );
}
export function refundSplit(
  total: number,
  fundedByVoucher: number,
  previousRefund: number,
  amount: number,
) {
  if (
    ![total, fundedByVoucher, previousRefund, amount].every(
      Number.isSafeInteger,
    ) ||
    total <= 0 ||
    previousRefund < 0 ||
    amount <= 0 ||
    fundedByVoucher < 0 ||
    fundedByVoucher > total ||
    previousRefund + amount > total
  )
    throw new Error("Financement incohérent.");
  const voucher = (n: number) =>
    Number(
      (BigInt(n) * BigInt(fundedByVoucher) + BigInt(Math.floor(total / 2))) /
        BigInt(total),
    );
  const restoredCents =
    voucher(previousRefund + amount) - voucher(previousRefund);
  return { restoredCents, cardCents: amount - restoredCents };
}
export function voucherExpiration(issued: Date) {
  const result = new Date(issued);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + 12);
  const last = new Date(
    Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0),
  ).getUTCDate();
  result.setUTCDate(Math.min(day, last));
  return result;
}
