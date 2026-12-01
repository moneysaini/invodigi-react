// ===== Dates, Money and Small Helpers =====
import { currencySymbol } from "./currencies.ts";

// Turns a Date into YYYY-MM-DD (the format a date input needs).
// Built from local date parts so it is correct in AU/NZ time zones.
export function toInputDate(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return year + "-" + month + "-" + day;
}

// Today's date as YYYY-MM-DD
export function getTodayDate(): string {
  return toInputDate(new Date());
}

// Converts YYYY-MM-DD to DD/MM/YYYY
export function formatDateDMY(isoDate: string): string {
  if (!isoDate) {
    return "";
  }
  const [year, month, day] = isoDate.split("-");
  return day + "/" + month + "/" + year;
}

// Formats a number as 100,000.00 – or 1,00,000.00 for Indian rupees (lakh grouping)
export function formatAmount(amount: number, currency?: string): string {
  return Number(amount || 0).toLocaleString(currency === "INR" ? "en-IN" : "en-AU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

// Formats a number as $100,000.00 (or £ / € / ₹ for those currencies)
export function formatMoney(amount: number, currency?: string): string {
  return currencySymbol(currency) + formatAmount(amount, currency);
}

// Amounts per currency, e.g. { AUD: 1100, NZD: 230 }
export type CurrencyTotals = Record<string, number>;

// "$1,100.00" for one currency, or "$1,100.00 AUD + $230.00 NZD" when there are several
export function formatCurrencyTotals(totals: CurrencyTotals): string {
  const entries = Object.entries(totals);
  if (entries.length === 0) {
    return formatMoney(0);
  }
  if (entries.length === 1) {
    return formatMoney(entries[0][1], entries[0][0]);
  }
  return entries.map(([code, amount]) => formatMoney(amount, code) + " " + code).join(" + ");
}

// "1 invoice" / "3 invoices"
export function countText(count: number, singular: string, plural: string): string {
  return count + " " + (count === 1 ? singular : plural);
}

// A short unique id, e.g. "m4x9k2ab"
export function makeId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}
