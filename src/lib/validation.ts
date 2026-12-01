// ===== Validation =====
// Each check gets a field's value and returns an error message, or "" when it is fine.
// Empty optional fields are always fine.
import { checkGstin, checkHsn, isIndianInvoice } from "./india.ts";
import { itemAmount } from "./invoices.ts";
import type { FormItem, InvoiceFieldKey, InvoiceForm, ItemErrors, ValidationResult } from "../types.ts";

// True when GST is added to this invoice (on the total, or on at least one item)
function chargesGst(form: InvoiceForm): boolean {
  if (form.taxType === "total") {
    return parseFloat(form.gstRate) > 0;
  }
  if (form.taxType === "item") {
    return form.items.some((item) => parseFloat(item.taxRate) > 0);
  }
  return false;
}

// A check for one invoice field: (value, whole form) → message
type FieldCheck = (value: string, form: InvoiceForm) => string;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Counts the digits in a value (ignores spaces, hyphens, brackets, +)
export function countDigits(value: string | undefined): number {
  return String(value ?? "").replace(/\D/g, "").length;
}

// True if the value only has digits, spaces and hyphens
function isDigitsSpacesHyphens(value: string): boolean {
  return /^[\d\s-]+$/.test(value);
}

export function checkRequired(label: string): (value: string) => string {
  return (value) => (value ? "" : label + " is required");
}

export function checkEmail(value: string): string {
  if (value && !EMAIL_PATTERN.test(value)) {
    return "Enter a valid email address, e.g. name@example.com";
  }
  return "";
}

export function checkPhone(value: string): string {
  if (!value) {
    return "";
  }
  if (!/^\+?[\d\s\-()]+$/.test(value)) {
    return "Phone number can only contain numbers, spaces and + - ( )";
  }
  const digits = countDigits(value);
  if (digits < 8 || digits > 15) {
    return "Enter a valid phone number (8 to 15 digits)";
  }
  return "";
}

// Label for the tax ID fields (seller, client, saved clients)
export const TAX_ID_LABEL = "Tax ID (ABN / GST No. / GSTIN)";

// On an invoice: "GSTIN" for Indian rupee invoices, the general label otherwise
export function taxIdLabel(currency: string): string {
  return isIndianInvoice(currency) ? "GSTIN" : TAX_ID_LABEL;
}

// Tax ID (ABN, GST Number, VAT number, ...) - optional, any country's format.
// Only letters, numbers, spaces, hyphens, dots and slashes are allowed.
export function checkTaxId(value: string): string {
  if (value && !/^[A-Za-z0-9\s./-]+$/.test(value)) {
    return "Tax ID can only contain letters, numbers, spaces and - . /";
  }
  return "";
}

// GST rate: a number from 0 to 100 (decimals allowed, e.g. 12.5)
export function checkGstRate(value: string): string {
  const rate = Number(value.trim());
  if (value.trim() === "" || Number.isNaN(rate) || rate < 0 || rate > 100) {
    return "Enter a GST rate from 0 to 100";
  }
  return "";
}

// Dates are YYYY-MM-DD, so comparing them as text works
const checkDueDate: FieldCheck = (value, form) => {
  const invoiceDate = form["invoice-date"];
  if (value && invoiceDate && value < invoiceDate) {
    return "Due date can't be before the invoice date";
  }
  return "";
};

// BSB is optional (not every country has one), but checked if filled in.
// On Indian invoices the same box is the IFSC code, e.g. HDFC0000123.
const checkBsb: FieldCheck = (value, form) => {
  if (isIndianInvoice(form.currency)) {
    return value && !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(value.toUpperCase())
      ? "Enter a valid 11-character IFSC code, e.g. HDFC0000123"
      : "";
  }
  if (value && !isDigitsSpacesHyphens(value)) {
    return "BSB can only contain numbers, spaces and hyphens";
  }
  return "";
};

const checkAccountNumber: FieldCheck = (value, form) => {
  if (!value) {
    return form["bank-bsb"].trim() ? "Enter the account number" : "";
  }
  if (!isDigitsSpacesHyphens(value)) {
    return "Account number can only contain numbers, spaces and hyphens";
  }
  return "";
};

// Client tax ID: a valid GSTIN on Indian invoices (optional – the client may be unregistered)
const checkClientTaxId: FieldCheck = (value, form) =>
  isIndianInvoice(form.currency) ? checkGstin(value) : checkTaxId(value);

// Seller tax ID: on Indian invoices with GST, the seller's GSTIN is required
const checkSellerTaxId: FieldCheck = (value, form) => {
  if (!isIndianInvoice(form.currency)) {
    return checkTaxId(value);
  }
  if (!value && chargesGst(form)) {
    return "GSTIN is required on a GST tax invoice";
  }
  return checkGstin(value);
};

// Seller state and Place of Supply: required on Indian invoices (they decide CGST + SGST or IGST)
function checkIndianState(message: string): FieldCheck {
  return (value, form) => (isIndianInvoice(form.currency) && !value ? message : "");
}

// Which check to run for each invoice field (fields not listed are not checked)
export const FIELD_CHECKS: Partial<Record<InvoiceFieldKey, FieldCheck>> = {
  "invoice-number": checkRequired("Invoice number"),
  "invoice-date": checkRequired("Invoice date"),
  "due-date": checkDueDate,
  "seller-name": checkRequired("Business name"),
  "seller-address": checkRequired("Address"),
  "seller-email": checkEmail,
  "seller-phone": checkPhone,
  "seller-abn": checkSellerTaxId,
  "seller-state": checkIndianState("Choose your state"),
  "place-of-supply": checkIndianState("Choose the place of supply"),
  "client-name": checkRequired("Client name"),
  "client-address": checkRequired("Client address"),
  "client-email": checkEmail,
  "client-phone": checkPhone,
  "client-abn": checkClientTaxId,
  "bank-bsb": checkBsb,
  "bank-account-number": checkAccountNumber
};

// Check one invoice field ("" when fine, or when the field has no check)
export function checkField(id: InvoiceFieldKey, form: InvoiceForm): string {
  const check = FIELD_CHECKS[id];
  return check ? check(form[id].trim(), form) : "";
}

// Discount: a percentage from 0 to 100, or an amount from 0 up to the subtotal
export function checkDiscount(form: InvoiceForm): string {
  if (form.discountType === "none") {
    return "";
  }
  const text = form.discountValue.trim();
  const value = Number(text);
  if (text === "" || Number.isNaN(value) || value < 0) {
    return "Enter a discount of 0 or more";
  }
  if (form.discountType === "percent" && value > 100) {
    return "A percentage discount can't be more than 100%";
  }
  const subtotal = form.items.reduce((sum, item) => sum + itemAmount(item), 0);
  if (form.discountType === "flat" && value > subtotal) {
    return "The discount can't be more than the subtotal";
  }
  return "";
}

// Check one line item. Completely empty rows are fine (they are left out of the PDF).
// The HSN / SAC code is only checked on Indian invoices, and the item's GST rate only when
// the tax type is "Per Item" (both are hidden otherwise).
export function checkItem(item: FormItem, form: InvoiceForm): ItemErrors {
  const rate = parseFloat(item.rate);
  const qty = parseFloat(item.qty);
  const service = item.service.trim();
  if (service === "" && !(rate > 0)) {
    return { service: "", hsn: "", rate: "", qty: "", taxRate: "" };
  }
  return {
    service: service ? "" : "Enter a description",
    hsn: isIndianInvoice(form.currency) ? checkHsn(item.hsn.trim()) : "",
    rate: rate > 0 ? "" : "Must be more than 0",
    qty: qty > 0 ? "" : "Must be more than 0",
    taxRate: form.taxType === "item" && checkGstRate(item.taxRate) ? "0 to 100" : ""
  };
}

// Check the whole invoice
export function validateInvoice(form: InvoiceForm): ValidationResult {
  const result: ValidationResult = { fields: {}, items: {}, count: 0 };

  (Object.keys(FIELD_CHECKS) as InvoiceFieldKey[]).forEach((id) => {
    const message = checkField(id, form);
    if (message) {
      result.fields[id] = message;
      result.count++;
    }
  });

  // One GST rate for the whole invoice (tax types "On Total" and "Deducted")
  const gstMessage = form.taxType === "total" || form.taxType === "deducted" ? checkGstRate(form.gstRate) : "";
  if (gstMessage) {
    result.gstRate = gstMessage;
    result.count++;
  }

  const discountMessage = checkDiscount(form);
  if (discountMessage) {
    result.discount = discountMessage;
    result.count++;
  }

  form.items.forEach((item) => {
    const messages = checkItem(item, form);
    const errorCount = Object.values(messages).filter(Boolean).length;
    if (errorCount) {
      result.items[item.id] = messages;
      result.count += errorCount;
    }
  });

  // The invoice needs at least one filled-in item
  const hasItem = form.items.some((item) => item.service.trim() !== "");
  if (!hasItem && result.count === 0) {
    result.items[form.items[0].id] = { service: "Add at least one item", hsn: "", rate: "", qty: "", taxRate: "" };
    result.count++;
  }
  return result;
}
