// Money is stored and sent as integer minor units (D16). These helpers turn it
// into what people type and read, using each currency's own decimal places
// (NGN and USD have 2, JPY has 0, KWD has 3).

const digitsCache = new Map<string, number>();

export function minorDigits(currency: string): number {
  const hit = digitsCache.get(currency);
  if (hit !== undefined) return hit;
  let digits = 2;
  try {
    digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    // Unknown code: assume cents.
  }
  digitsCache.set(currency, digits);
  return digits;
}

export function formatMoney(minor: number, currency: string, options: { signed?: boolean; compact?: boolean; symbol?: boolean } = {}): string {
  const digits = minorDigits(currency);
  const major = minor / 10 ** digits;
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency,
      ...(options.symbol ? { currencyDisplay: "narrowSymbol" } : {}),
      ...(options.compact ? { notation: "compact", maximumFractionDigits: 1 } : { minimumFractionDigits: digits, maximumFractionDigits: digits }),
      ...(options.signed ? { signDisplay: "exceptZero" } : {}),
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(digits)}`;
  }
}

/**
 * For tight spaces like stat tiles: the currency symbol, exact below 10,000
 * major units and compact above (₦631.5K). The page shows the currency code nearby.
 */
export function formatMoneyShort(minor: number, currency: string, options: { signed?: boolean } = {}): string {
  const major = Math.abs(minor) / 10 ** minorDigits(currency);
  return formatMoney(minor, currency, { ...options, symbol: true, compact: major >= 10_000 });
}

/** "1,250.50" → 125050 for a 2-digit currency. Null if it isn't a usable amount. */
export function parseMoney(input: string, currency: string): number | null {
  const cleaned = input.replace(/[,\s]/g, "").replace(/^[^\d.-]+/, "");
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const digits = minorDigits(currency);
  const [whole, frac = ""] = cleaned.replace("-", "").split(".");
  if (frac.length > digits) return null;
  const minor = Number(whole) * 10 ** digits + Number(frac.padEnd(digits, "0") || 0);
  if (!Number.isSafeInteger(minor)) return null;
  return cleaned.startsWith("-") ? -minor : minor;
}

/** Minor units → the plain number to prefill an input with ("1250.50"). */
export const toInputAmount = (minor: number, currency: string) => (minor / 10 ** minorDigits(currency)).toFixed(minorDigits(currency));

/** Common currencies first; any ISO code can still be typed. */
export const COMMON_CURRENCIES = ["NGN", "USD", "GBP", "EUR", "GHS", "KES", "ZAR", "CAD"];
