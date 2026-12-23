import {
  currencyMinorUnits,
  isKnownCurrency,
  toMajorString,
} from "@abonten/core/money";
import { formatMoney } from "@abonten/core/money/formatMoney";

// Amounts in the Shop travel as integer minor units with their currency.
// A seller types prices in major units ("25", "12,50", "1 500"); these turn
// that text into minor units with the currency's own exponent (never a
// float) and back into the text a field starts with.

/** "GH₵25.00" in the app's language. */
export function shopMoney(
  amountMinor: number,
  currency: string,
  locale: string,
): string {
  if (!isKnownCurrency(currency)) return String(amountMinor);
  return formatMoney({ amountMinor, currency }, { locale });
}

/** The text a price field starts with: "25", "12.50" (empty for null). */
export function minorToInput(
  amountMinor: number | null | undefined,
  currency: string,
): string {
  if (amountMinor == null || !isKnownCurrency(currency)) return "";
  const text = toMajorString({ amountMinor, currency });
  // "25.00" reads as more than the seller typed; keep whole amounts whole.
  return text.replace(/[.]0+$/, "");
}

/**
 * Typed major units → minor units, or null when the text is not an amount.
 * The last "." or "," followed by at most the currency's number of decimals
 * is the decimal mark (French and German type "12,50"); every other mark,
 * space or thin space is digit grouping.
 */
export function inputToMinor(text: string, currency: string): number | null {
  if (!isKnownCurrency(currency)) return null;
  const exponent = currencyMinorUnits(currency);
  const compact = text.replace(/[\s  ']/g, "");
  if (compact === "") return null;
  if (!/^[0-9.,]+$/.test(compact)) return null;
  const last = Math.max(compact.lastIndexOf("."), compact.lastIndexOf(","));
  let whole = compact;
  let fraction = "";
  if (last >= 0) {
    const tail = compact.slice(last + 1);
    if (exponent > 0 && tail.length > 0 && tail.length <= exponent) {
      whole = compact.slice(0, last);
      fraction = tail;
    } else if (tail.length === 0) {
      whole = compact.slice(0, last);
    }
  }
  const digits = whole.replace(/[.,]/g, "");
  if (digits === "" && fraction === "") return null;
  if (!/^[0-9]*$/.test(digits) || !/^[0-9]*$/.test(fraction)) return null;
  const minor =
    Number(digits || "0") * 10 ** exponent +
    Number((fraction || "").padEnd(exponent, "0") || "0");
  return Number.isSafeInteger(minor) ? minor : null;
}

/** A whole number typed in a field ("12"), or null for empty / not one. */
export function inputToCount(text: string): number | null {
  const compact = text.replace(/[\s  .,']/g, "");
  if (!/^[0-9]+$/.test(compact)) return null;
  const n = Number(compact);
  return Number.isSafeInteger(n) ? n : null;
}
