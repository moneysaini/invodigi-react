// ===== Currencies and GST Rates =====
// Each invoice has its own currency and GST rate, both picked on the invoice page.
// (Older versions had an Australia / New Zealand switch – see legacyCurrency / legacyGstRate.)
import type { LegacyCountryCode } from "../types.ts";

export interface Currency {
  code: string;    // e.g. "AUD"
  name: string;    // e.g. "Australian Dollar"
  symbol: string;  // shown before amounts, e.g. "$" (₹ uses a small extra font in the PDF)
  flag: string;    // flag picture in public/flags/, e.g. "au" → /flags/au.svg
}

export const CURRENCIES: Currency[] = [
  { code: "AUD", name: "Australian Dollar", symbol: "$", flag: "au" },
  { code: "NZD", name: "New Zealand Dollar", symbol: "$", flag: "nz" },
  { code: "USD", name: "US Dollar", symbol: "$", flag: "us" },
  { code: "CAD", name: "Canadian Dollar", symbol: "$", flag: "ca" },
  { code: "SGD", name: "Singapore Dollar", symbol: "$", flag: "sg" },
  { code: "FJD", name: "Fijian Dollar", symbol: "$", flag: "fj" },
  { code: "GBP", name: "British Pound", symbol: "£", flag: "gb" },
  { code: "EUR", name: "Euro", symbol: "€", flag: "eu" },
  { code: "INR", name: "Indian Rupee", symbol: "₹", flag: "in" }
];

// The currency for a code (Australian Dollar if unknown)
export function findCurrency(code: string): Currency {
  return CURRENCIES.find((currency) => currency.code === code) ?? CURRENCIES[0];
}

export const DEFAULT_CURRENCY = "AUD";
export const DEFAULT_GST_RATE = "10";

// GST rates in the dropdown; any other rate is typed in with "Custom…"
//   INR: India's GST slabs (0%, 5%, 18%, 40%); others: 0% / 10% (AU) / 15% (NZ)
export function gstPresets(currency: string): string[] {
  return currency === "INR" ? ["0", "5", "18", "40"] : ["0", "10", "15"];
}

// Name of the tax ID printed on the PDF, by invoice currency:
//   AUD → "ABN", NZD → "GST Number", INR → "GSTIN", anything else → "Tax ID"
export function taxIdName(currency: string): string {
  switch (currency) {
    case "AUD": return "ABN";
    case "NZD": return "GST Number";
    case "INR": return "GSTIN";
    default: return "Tax ID";
  }
}

// Symbol for a currency code ("$" if unknown)
export function currencySymbol(code: string | undefined): string {
  return CURRENCIES.find((currency) => currency.code === code)?.symbol ?? "$";
}

// Currency for data saved with the old country switch: NZ → NZD, anything else → AUD
export function legacyCurrency(country: LegacyCountryCode | undefined): string {
  return country === "NZ" ? "NZD" : DEFAULT_CURRENCY;
}

// GST rate for data saved with the old country switch: NZ → 15%, anything else → 10%
export function legacyGstRate(country: LegacyCountryCode | undefined): string {
  return country === "NZ" ? "15" : DEFAULT_GST_RATE;
}
