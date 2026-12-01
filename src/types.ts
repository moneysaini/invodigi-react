// ===== Shared Types =====
// The shapes of the data InvoDigi saves and works with.

// Older versions had an Australia / New Zealand switch. Data saved back then still has
// a "country" field; it is only read to pick the currency / GST rate for that old data.
export type LegacyCountryCode = "AU" | "NZ";

// Uploaded logo (PNG, resized to at most 600 px)
export interface Logo {
  dataUrl: string;
  width: number;
  height: number;
}

// Business details, bank details and notes – remembered for the next invoice
// ("seller-state" is the GST state code, used for invoices in Indian rupees)
export type SavedFieldKey =
  | "seller-name" | "seller-address" | "seller-email" | "seller-phone" | "seller-abn" | "seller-state"
  | "bank-account-name" | "bank-bsb" | "bank-account-number" | "notes";

// How tax is applied (right-hand panel on the invoice page):
//   total    = GST added on the total (one rate for the whole invoice)
//   deducted = tax taken off the total (e.g. withholding tax / TDS)
//   item     = each line item has its own GST rate
//   none     = no tax
export type TaxType = "total" | "deducted" | "item" | "none";

// Discount on the subtotal: none, a percentage, or a flat amount
export type DiscountType = "none" | "percent" | "flat";

// Saved with the business details (same shape as the HTML version)
export type SavedDetails = Partial<Record<SavedFieldKey, string>> & {
  currency?: string;            // last currency used, e.g. "AUD" (used for the next invoice)
  gstRate?: string;             // last GST rate used, e.g. "10" (used for the next invoice)
  taxType?: TaxType;            // last tax type used (used for the next invoice)
  country?: LegacyCountryCode;  // old versions only
  logo?: Logo | null;
};

// Bill To fields
export type ClientFieldKey = "client-name" | "client-address" | "client-email" | "client-phone" | "client-abn";

// Every text field on the invoice form
// ("place-of-supply" is the GST state code of the client, for invoices in Indian rupees)
export type InvoiceFieldKey =
  | "invoice-number" | "invoice-date" | "due-date" | "place-of-supply" | SavedFieldKey | ClientFieldKey;

// A saved client
export interface ClientData {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId: string;
}

export interface Client extends ClientData {
  id: string;
  country?: LegacyCountryCode;  // old versions only
}

// A line item as saved with an invoice
export interface SavedItem {
  service: string;
  hsn?: string;      // HSN / SAC code (Indian invoices)
  rate: number;
  qty: number;
  amount: number;
  taxRate?: number;  // this item's GST rate (tax type "item" only)
}

export type InvoiceStatus = "outstanding" | "paid";

// A saved invoice (shown on the Invoices page)
export interface Invoice {
  id: string;
  number: string;
  currency: string;             // e.g. "AUD"
  country?: LegacyCountryCode;  // old versions only
  date: string;      // YYYY-MM-DD
  dueDate: string;   // YYYY-MM-DD, or "" = on receipt
  clientName: string;
  total: number;
  gstRate: number;
  taxType?: TaxType;            // missing on older invoices = "total"
  discountType?: DiscountType;  // missing on older invoices = "none"
  discountValue?: number;       // percent or amount, depending on discountType
  status: InvoiceStatus;
  fields: Partial<Record<InvoiceFieldKey, string>>;
  items: SavedItem[];
}

// What the invoice page passes when saving (id and status are added on first save)
export type InvoiceRecord = Omit<Invoice, "id" | "status">;

// A line item while editing (values are text, as typed)
export interface FormItem {
  id: string;
  service: string;
  hsn: string;       // HSN / SAC code (only shown for Indian invoices)
  rate: string;
  qty: string;
  taxRate: string;   // GST % for this item (only shown when tax type is "item")
}

// The whole invoice form while editing
export type InvoiceForm = Record<InvoiceFieldKey, string> & {
  currency: string;
  taxType: TaxType;
  gstRate: string;            // used by tax types "total" and "deducted"
  discountType: DiscountType;
  discountValue: string;
  items: FormItem[];
};

export interface Totals {
  taxType: TaxType;
  subtotal: number;
  discount: number;           // amount taken off the subtotal (0 = no discount)
  gstPercent: number | null;  // the rate, or null when items have different rates
  gstAmount: number;          // tax amount (added, or taken off for "deducted")
  grandTotal: number;
}

// Error messages for one line item ("" when fine)
export interface ItemErrors {
  service: string;
  hsn: string;
  rate: string;
  qty: string;
  taxRate: string;
}

// Error messages shown on the invoice form
export interface FormErrors {
  fields: Partial<Record<InvoiceFieldKey, string>>;
  items: Record<string, ItemErrors>;
  gstRate?: string;   // GST rate out of range
  discount?: string;  // discount out of range
}

export interface ValidationResult extends FormErrors {
  count: number;
}

// Paid / Outstanding / Overdue (overdue = outstanding and past the due date)
export type DisplayStatus = "paid" | "outstanding" | "overdue";
