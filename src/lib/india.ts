// ===== Indian GST =====
// Used when an invoice is in Indian rupees (INR):
//  - the seller's state and the Place of Supply decide how GST is shown:
//      same state      → CGST + SGST (half each), or CGST + UTGST in a Union Territory
//      different state → IGST (the full rate)
//  - GSTIN format check, HSN / SAC code check

export const INDIA_CURRENCY = "INR";

// True when the invoice uses the Indian GST rules
export function isIndianInvoice(currency: string): boolean {
  return currency === INDIA_CURRENCY;
}

export interface IndianState {
  code: string;  // GST state code, e.g. "07" (also the first 2 digits of a GSTIN)
  name: string;
  ut: boolean;   // Union Territory without its own legislature → UTGST instead of SGST
}

// States and Union Territories with their GST state codes
export const INDIAN_STATES: IndianState[] = [
  { code: "35", name: "Andaman and Nicobar Islands", ut: true },
  { code: "37", name: "Andhra Pradesh", ut: false },
  { code: "12", name: "Arunachal Pradesh", ut: false },
  { code: "18", name: "Assam", ut: false },
  { code: "10", name: "Bihar", ut: false },
  { code: "04", name: "Chandigarh", ut: true },
  { code: "22", name: "Chhattisgarh", ut: false },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu", ut: true },
  { code: "07", name: "Delhi", ut: false },
  { code: "30", name: "Goa", ut: false },
  { code: "24", name: "Gujarat", ut: false },
  { code: "06", name: "Haryana", ut: false },
  { code: "02", name: "Himachal Pradesh", ut: false },
  { code: "01", name: "Jammu and Kashmir", ut: false },
  { code: "20", name: "Jharkhand", ut: false },
  { code: "29", name: "Karnataka", ut: false },
  { code: "32", name: "Kerala", ut: false },
  { code: "38", name: "Ladakh", ut: true },
  { code: "31", name: "Lakshadweep", ut: true },
  { code: "23", name: "Madhya Pradesh", ut: false },
  { code: "27", name: "Maharashtra", ut: false },
  { code: "14", name: "Manipur", ut: false },
  { code: "17", name: "Meghalaya", ut: false },
  { code: "15", name: "Mizoram", ut: false },
  { code: "13", name: "Nagaland", ut: false },
  { code: "21", name: "Odisha", ut: false },
  { code: "34", name: "Puducherry", ut: false },
  { code: "03", name: "Punjab", ut: false },
  { code: "08", name: "Rajasthan", ut: false },
  { code: "11", name: "Sikkim", ut: false },
  { code: "33", name: "Tamil Nadu", ut: false },
  { code: "36", name: "Telangana", ut: false },
  { code: "16", name: "Tripura", ut: false },
  { code: "09", name: "Uttar Pradesh", ut: false },
  { code: "05", name: "Uttarakhand", ut: false },
  { code: "19", name: "West Bengal", ut: false },
  { code: "97", name: "Other Territory", ut: true }
];

export function findState(code: string): IndianState | undefined {
  return INDIAN_STATES.find((state) => state.code === code);
}

// "Delhi (07)" – how a state is printed on the invoice
export function stateLabel(code: string): string {
  const state = findState(code);
  return state ? state.name + " (" + state.code + ")" : "";
}

// One GST line on the invoice, e.g. { label: "CGST (9%)", amount: 90 }
export interface GstLine {
  label: string;
  amount: number;
}

// Percentages like 9 or 2.5 (no trailing zeros)
function percent(value: number): string {
  return String(Math.round(value * 1000) / 1000) + "%";
}

// " (9%)" after a tax name, or nothing when items have different rates (gstPercent = null)
function rateSuffix(gstPercent: number | null, divideBy = 1): string {
  return gstPercent === null ? "" : " (" + percent(gstPercent / divideBy) + ")";
}

// The GST line(s) to show under the subtotal:
//   not INR                 → "GST (10%)"
//   INR, same state         → "CGST (9%)" + "SGST (9%)"  (UTGST in a Union Territory)
//   INR, different states   → "IGST (18%)"
// (no "(x%)" when line items have different rates)
export function gstLines(
  currency: string, gstPercent: number | null, gstAmount: number, sellerState: string, placeOfSupply: string
): GstLine[] {
  if (!isIndianInvoice(currency)) {
    return [{ label: "GST" + rateSuffix(gstPercent), amount: gstAmount }];
  }
  if (sellerState && sellerState === placeOfSupply) {
    // Split in half; the second half takes any rounding cent so both add up exactly
    const central = Math.round((gstAmount / 2) * 100) / 100;
    const localName = findState(sellerState)?.ut ? "UTGST" : "SGST";
    return [
      { label: "CGST" + rateSuffix(gstPercent, 2), amount: central },
      { label: localName + rateSuffix(gstPercent, 2), amount: gstAmount - central }
    ];
  }
  return [{ label: "IGST" + rateSuffix(gstPercent), amount: gstAmount }];
}

// GSTIN: 15 characters, e.g. 07AAACB1234C1Z5
// (2-digit state code, 10-character PAN, entity number, "Z", check character)
const GSTIN_PATTERN = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;

export function checkGstin(value: string): string {
  if (!value) {
    return "";
  }
  if (!GSTIN_PATTERN.test(value.toUpperCase().replace(/\s/g, ""))) {
    return "Enter a valid 15-character GSTIN, e.g. 07AAACB1234C1Z5";
  }
  if (!findState(value.slice(0, 2))) {
    return "The first 2 digits of a GSTIN must be a state code, e.g. 07 for Delhi";
  }
  return "";
}

// HSN (goods) or SAC (services) code: optional, 4 to 8 digits
export function checkHsn(value: string): string {
  if (value && !/^\d{4,8}$/.test(value)) {
    return "HSN / SAC must be 4 to 8 digits";
  }
  return "";
}
