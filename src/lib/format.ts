export const pct = (n: number, digits = 0): string =>
  `${(n * 100).toFixed(digits)}%`;

export const usd = (n: number): string =>
  n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: n >= 100 ? 0 : 2,
  });

export const compact = (n: number): string =>
  Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);

export const clamp = (n: number, min: number, max: number): number =>
  Math.max(min, Math.min(max, n));

export const shortAddr = (addr?: string): string =>
  addr ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "";
