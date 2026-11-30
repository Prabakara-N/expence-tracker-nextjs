const inr = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });

const safe = (n: number) => (Number.isFinite(n) ? n : 0);

export const formatMoney = (n: number) => inr.format(safe(n));
export const formatCompact = (n: number) => `₹${compact.format(safe(n))}`;
