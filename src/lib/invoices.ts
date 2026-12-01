// ===== Invoice Numbers, Totals and Status =====
import { getTodayDate } from "./format.ts";
import { gstLines, isIndianInvoice } from "./india.ts";
import type { GstLine } from "./india.ts";
import type { DiscountType, DisplayStatus, Invoice, TaxType, Totals } from "../types.ts";

// Format: INV0001, INV0002, INV0003 ... (keeps counting up, never resets)
const INVOICE_PREFIX = "INV";
const INVOICE_DIGITS = 4;

// The number part of an invoice number (e.g. 9 for "INV0009").
// Returns 0 if the number is in a different format.
export function getInvoiceSequence(invoiceNumber: string | null | undefined): number {
  const match = /^INV(\d+)$/.exec(invoiceNumber ?? "");
  return match ? parseInt(match[1], 10) : 0;
}

// Next invoice number: one more than the last saved / downloaded invoice
export function nextInvoiceNumber(lastInvoiceNumber: string | null): string {
  return INVOICE_PREFIX + String(getInvoiceSequence(lastInvoiceNumber) + 1).padStart(INVOICE_DIGITS, "0");
}

// Anything with a rate and a quantity (as typed text or as saved numbers)
interface RateAndQty {
  rate: string | number;
  qty: string | number;
}

// Amount for one line item = Rate x Quantity
export function itemAmount(item: RateAndQty): number {
  return (parseFloat(String(item.rate)) || 0) * (parseFloat(String(item.qty)) || 0);
}

// Everything the totals depend on (the invoice form has all of these)
export interface TotalsInput {
  items: (RateAndQty & { taxRate?: string | number })[];
  taxType: TaxType;
  gstRate: string | number;
  discountType: DiscountType;
  discountValue: string | number;
}

const toNumber = (value: string | number | undefined): number => parseFloat(String(value ?? "")) || 0;

// Subtotal  = sum of all item amounts
// Discount  = a % of the subtotal, or a flat amount (never more than the subtotal)
// Tax       = on (subtotal − discount):
//               total / deducted → one rate for everything
//               item             → each item's own rate (each item gets its share of the discount)
//               none             → 0
// Grand Total = subtotal − discount + tax   (or − tax when the tax is deducted)
export function calculateTotals(input: TotalsInput): Totals {
  const { items, taxType } = input;
  const subtotal = items.reduce((sum, item) => sum + itemAmount(item), 0);

  const discountValue = Math.max(0, toNumber(input.discountValue));
  let discount = 0;
  if (input.discountType === "percent") {
    discount = (subtotal * Math.min(discountValue, 100)) / 100;
  } else if (input.discountType === "flat") {
    discount = Math.min(discountValue, subtotal);
  }
  const afterDiscount = subtotal - discount;

  let gstPercent: number | null = 0;
  let gstAmount = 0;
  if (taxType === "total" || taxType === "deducted") {
    gstPercent = toNumber(input.gstRate);
    gstAmount = (afterDiscount * gstPercent) / 100;
  } else if (taxType === "item") {
    const share = subtotal > 0 ? afterDiscount / subtotal : 0; // spreads the discount over the items
    gstAmount = items.reduce((sum, item) => sum + (itemAmount(item) * share * toNumber(item.taxRate)) / 100, 0);
    // One rate for every item (that has an amount) → show it, e.g. "GST (10%)"; mixed rates → null
    const rates = new Set(items.filter((item) => itemAmount(item) !== 0).map((item) => toNumber(item.taxRate)));
    gstPercent = rates.size === 1 ? [...rates][0] : rates.size === 0 ? 0 : null;
  }

  const grandTotal = taxType === "deducted" ? afterDiscount - gstAmount : afterDiscount + gstAmount;
  return { taxType, subtotal, discount, gstPercent, gstAmount, grandTotal };
}

// "Tax Invoice" title: only when GST is added (on the total or per item) and is more than 0
export function isTaxInvoice(totals: Totals): boolean {
  return (totals.taxType === "total" || totals.taxType === "item") && totals.gstAmount > 0;
}

// The lines shown between Subtotal and Grand Total (screen and PDF), e.g.
//   Discount (10%)  −$100.00
//   GST (10%)        $90.00          (India: CGST + SGST, or IGST)
//   Tax Deducted (2%) −$18.00        (India: TDS)
// Amounts that are taken off are negative.
export function summaryLines(
  totals: Totals, discountType: DiscountType, discountValue: string | number,
  currency: string, sellerState: string, placeOfSupply: string
): GstLine[] {
  const lines: GstLine[] = [];
  if (totals.discount > 0) {
    const label = discountType === "percent" ? "Discount (" + toNumber(discountValue) + "%)" : "Discount";
    lines.push({ label, amount: -totals.discount });
  }
  if (totals.taxType === "deducted") {
    const name = isIndianInvoice(currency) ? "TDS" : "Tax Deducted";
    lines.push({ label: name + " (" + totals.gstPercent + "%)", amount: -totals.gstAmount });
  } else if (totals.taxType !== "none") {
    lines.push(...gstLines(currency, totals.gstPercent, totals.gstAmount, sellerState, placeOfSupply));
  }
  return lines;
}

// Paid, Overdue (due date has passed) or Outstanding
export function getInvoiceStatus(invoice: Pick<Invoice, "status" | "dueDate">): DisplayStatus {
  if (invoice.status === "paid") {
    return "paid";
  }
  if (invoice.dueDate && invoice.dueDate < getTodayDate()) {
    return "overdue";
  }
  return "outstanding";
}
