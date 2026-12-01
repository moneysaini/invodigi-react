// ===== PDF Invoice =====
// Builds the A4 PDF with jsPDF – same layout as the HTML version.
// All positions are in mm (A4 = 210 x 297 mm).
//
// Invoices in Indian rupees also show: GSTIN, the seller's State, Place of Supply,
// an HSN / SAC column, and CGST + SGST (same state) or IGST (different state).
import { jsPDF } from "jspdf";
import { formatAmount, formatDateDMY, formatMoney } from "./format.ts";
import { isTaxInvoice, itemAmount, summaryLines } from "./invoices.ts";
import { isIndianInvoice, stateLabel } from "./india.ts";
import { taxIdName } from "./currencies.ts";
import { RUPEE_FONT_BOLD, RUPEE_FONT_REGULAR } from "./rupeeFont.ts";import type { FormItem, InvoiceFieldKey, InvoiceForm, Logo, Totals } from "../types.ts";

const BLUE: [number, number, number] = [30, 79, 156];
const PAGE_LEFT = 15;
const PAGE_RIGHT = 195;
const PAGE_BOTTOM = 275;

// Table columns (x positions; "Right" = right edge of right-aligned text).
// The description gets narrower when the HSN / SAC (India) and GST % (per item tax) columns show.
interface Columns {
  hsnLeft: number | null;   // null = no HSN / SAC column
  rateRight: number;
  qtyRight: number;
  taxRight: number | null;  // null = no GST % column
  descriptionWidth: number;
}

function tableColumns(showHsn: boolean, showTax: boolean): Columns {
  if (showTax) {
    return {
      hsnLeft: showHsn ? 76 : null,
      rateRight: 128, qtyRight: 146, taxRight: 162,
      descriptionWidth: showHsn ? 55 : 80
    };
  }
  return {
    hsnLeft: showHsn ? 84 : null,
    rateRight: 135, qtyRight: 160, taxRight: null,
    descriptionWidth: showHsn ? 63 : 90
  };
}

// One "From" or "Bill To" block
interface Party {
  name: string;
  address: string;
  email: string;
  phone: string;
  taxId: string;
  extraLines: string[];  // e.g. "State: Delhi (07)" or "Place of Supply: Delhi (07)"
}

// Small blue uppercase heading (FROM, BILL TO, PAYMENT DETAILS, NOTES)
function drawHeading(doc: jsPDF, title: string, x: number, y: number): void {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...BLUE);
  doc.text(title, x, y);
  doc.setTextColor(0, 0, 0);
}

// Draw a "From" or "Bill To" block. Returns the y position below it.
function drawParty(doc: jsPDF, title: string, party: Party, taxIdLabel: string, x: number, y: number): number {
  drawHeading(doc, title, x, y);

  // Name in bold
  y += 6;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(party.name || "-", x, y);

  // Address (can be several lines), email, phone, tax ID, then any extra lines (India)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const lines = doc.splitTextToSize(party.address, 85) as string[];
  if (party.email) lines.push("Email: " + party.email);
  if (party.phone) lines.push("Phone: " + party.phone);
  if (party.taxId) lines.push(taxIdLabel + ": " + party.taxId);
  lines.push(...party.extraLines);
  lines.forEach((line) => {
    if (line) {
      y += 5;
      doc.text(line, x, y);
    }
  });
  return y;
}

// Draw a heading with lines of text under it (payment details, notes)
function drawTextBlock(doc: jsPDF, title: string, lines: string[], x: number, y: number): void {
  drawHeading(doc, title, x, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  lines.forEach((line) => {
    y += 5;
    doc.text(line, x, y);
  });
}

// Draw the blue table header row. Returns the y position below it.
function drawTableHeader(doc: jsPDF, y: number, columns: Columns): number {
  doc.setFillColor(...BLUE);
  doc.rect(PAGE_LEFT, y, PAGE_RIGHT - PAGE_LEFT, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text("Service Description", PAGE_LEFT + 3, y + 5.5);
  if (columns.hsnLeft !== null) {
    doc.text("HSN / SAC", columns.hsnLeft, y + 5.5);
  }
  doc.text("Rate", columns.rateRight, y + 5.5, { align: "right" });
  doc.text(columns.taxRight !== null ? "Qty" : "Quantity", columns.qtyRight, y + 5.5, { align: "right" });
  if (columns.taxRight !== null) {
    doc.text("GST %", columns.taxRight, y + 5.5, { align: "right" });
  }
  doc.text("Amount", PAGE_RIGHT - 3, y + 5.5, { align: "right" });

  doc.setTextColor(0, 0, 0);
  doc.setFont("helvetica", "normal");
  return y + 8;
}

// Helvetica has no ₹ sign: add the tiny "Rupee" font (only the ₹ glyph) to this PDF
function addRupeeFont(doc: jsPDF): void {
  doc.addFileToVFS("Rupee-Regular.ttf", RUPEE_FONT_REGULAR);
  doc.addFont("Rupee-Regular.ttf", "Rupee", "normal");
  doc.addFileToVFS("Rupee-Bold.ttf", RUPEE_FONT_BOLD);
  doc.addFont("Rupee-Bold.ttf", "Rupee", "bold");
}

export interface PdfInput {
  form: InvoiceForm;     // invoice form values (same field names as the HTML version), incl. currency
  items: FormItem[];     // line items
  totals: Totals;        // from calculateTotals
  logo: Logo | null;
}

export function buildInvoicePdf({ form, items, totals, logo }: PdfInput): jsPDF {
  const value = (id: InvoiceFieldKey): string => form[id].trim();
  const currency = form.currency;
  const india = isIndianInvoice(currency);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  if (india) {
    addRupeeFont(doc);
  }

  // Draw an amount right-aligned at x, in the current font and size.
  // Rupees: the number in Helvetica, then the ₹ sign in the Rupee font just before it.
  // Negative amounts (discount, tax deducted) get a minus before the symbol: -$100.00
  function drawMoney(amount: number, x: number, y: number): void {
    const minus = amount < 0 ? "-" : "";
    if (!india) {
      doc.text(minus + formatMoney(Math.abs(amount), currency), x, y, { align: "right" });
      return;
    }
    const number = formatAmount(Math.abs(amount), currency);
    doc.text(number, x, y, { align: "right" });
    const numberWidth = doc.getTextWidth(number);
    const { fontName, fontStyle } = doc.getFont();
    doc.setFont("Rupee", fontStyle === "bold" ? "bold" : "normal");
    doc.text("₹", x - numberWidth - 0.3, y, { align: "right" });
    const symbolWidth = doc.getTextWidth("₹");
    doc.setFont(fontName, fontStyle);
    if (minus) {
      doc.text(minus, x - numberWidth - 0.3 - symbolWidth, y, { align: "right" });
    }
  }

  // --- Header: thin blue strip across the top ---
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, 210, 4, "F");

  // Logo on the left (fits inside 55 x 25 mm, keeping its shape)
  if (logo) {
    const scale = Math.min(55 / logo.width, 25 / logo.height);
    // "FAST" compresses the image so the PDF file stays small
    doc.addImage(logo.dataUrl, "PNG", PAGE_LEFT, 12, logo.width * scale, logo.height * scale, undefined, "FAST");
  }

  // Title on the right: invoices that include GST must be titled "Tax Invoice"
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...BLUE);
  doc.text(isTaxInvoice(totals) ? "TAX INVOICE" : "INVOICE", PAGE_RIGHT, 22, { align: "right" });

  // Invoice number and dates under the title (no due date = due on receipt)
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(80, 80, 80);
  const dueDate = value("due-date");
  doc.text("Invoice No: " + value("invoice-number"), PAGE_RIGHT, 30, { align: "right" });
  doc.text("Date: " + formatDateDMY(value("invoice-date")), PAGE_RIGHT, 35, { align: "right" });
  doc.text("Due Date: " + (dueDate ? formatDateDMY(dueDate) : "On Receipt"), PAGE_RIGHT, 40, { align: "right" });

  // Divider line under the header
  doc.setDrawColor(214, 224, 238);
  doc.line(PAGE_LEFT, 47, PAGE_RIGHT, 47);
  doc.setTextColor(0, 0, 0);

  // --- Seller (left) and client (right) ---
  const sellerState = value("seller-state");
  const placeOfSupply = value("place-of-supply");
  const seller: Party = {
    name: value("seller-name"),
    address: value("seller-address"),
    email: value("seller-email"),
    phone: value("seller-phone"),
    taxId: value("seller-abn"),
    extraLines: india && sellerState ? ["State: " + stateLabel(sellerState)] : []
  };
  const client: Party = {
    name: value("client-name"),
    address: value("client-address"),
    email: value("client-email"),
    phone: value("client-phone"),
    taxId: value("client-abn"),
    extraLines: india && placeOfSupply ? ["Place of Supply: " + stateLabel(placeOfSupply)] : []
  };
  // "ABN" (AUD), "GST Number" (NZD), "GSTIN" (INR), or "Tax ID" for other currencies
  const taxIdLabel = taxIdName(currency);
  const sellerEnd = drawParty(doc, "FROM", seller, taxIdLabel, PAGE_LEFT, 57);
  const clientEnd = drawParty(doc, "BILL TO", client, taxIdLabel, 110, 57);
  let y = Math.max(sellerEnd, clientEnd) + 12;

  // --- Line items table (completely empty rows are skipped) ---
  const columns = tableColumns(india, form.taxType === "item");
  y = drawTableHeader(doc, y, columns);
  items
    .filter((item) => item.service.trim() !== "" || itemAmount(item) !== 0)
    .forEach((item) => {
      // Long service names wrap onto several lines
      const serviceLines = doc.splitTextToSize(item.service.trim() || "-", columns.descriptionWidth) as string[];
      const rowHeight = serviceLines.length * 5 + 3;

      // Start a new page if this row will not fit
      if (y + rowHeight > PAGE_BOTTOM) {
        doc.addPage();
        y = drawTableHeader(doc, 20, columns);
      }

      doc.text(serviceLines, PAGE_LEFT + 3, y + 5.5);
      if (columns.hsnLeft !== null) {
        doc.text(item.hsn.trim(), columns.hsnLeft, y + 5.5);
      }
      drawMoney(parseFloat(item.rate) || 0, columns.rateRight, y + 5.5);
      doc.text(String(parseFloat(item.qty) || 0), columns.qtyRight, y + 5.5, { align: "right" });
      if (columns.taxRight !== null) {
        doc.text((parseFloat(item.taxRate) || 0) + "%", columns.taxRight, y + 5.5, { align: "right" });
      }
      drawMoney(itemAmount(item), PAGE_RIGHT - 3, y + 5.5);

      // Light grey line under each row
      y += rowHeight;
      doc.setDrawColor(220, 220, 220);
      doc.line(PAGE_LEFT, y, PAGE_RIGHT, y);
    });

  // --- Totals (right side) ---
  // Discount, then "GST (10%)" – or for India "CGST (9%)" + "SGST (9%)" / "IGST (18%)",
  // or the tax deducted (amounts taken off are negative)
  const taxLines = summaryLines(totals, form.discountType, form.discountValue, currency, sellerState, placeOfSupply);
  if (y + 28 + taxLines.length * 7 > PAGE_BOTTOM) {
    doc.addPage();
    y = 20;
  }
  y += 10;
  doc.setFontSize(10);
  doc.text("Subtotal", 125, y);
  drawMoney(totals.subtotal, PAGE_RIGHT - 3, y);

  taxLines.forEach((line) => {
    y += 7;
    doc.text(line.label, 125, y);
    drawMoney(line.amount, PAGE_RIGHT - 3, y);
  });

  // Grand total in a blue box, with the currency code (e.g. AUD)
  y += 4;
  doc.setFillColor(...BLUE);
  doc.rect(120, y, PAGE_RIGHT - 120, 10, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Grand Total (" + currency + ")", 125, y + 6.5);
  drawMoney(totals.grandTotal, PAGE_RIGHT - 3, y + 6.5);
  doc.setTextColor(0, 0, 0);
  y += 10;

  // --- Payment details (left) and notes (right), only when filled in ---
  const paymentLines: string[] = [];
  if (value("bank-account-name")) {
    paymentLines.push("Account Name: " + value("bank-account-name"));
  }
  if (value("bank-bsb")) {
    paymentLines.push((india ? "IFSC: " : "BSB: ") + value("bank-bsb"));
  }
  if (value("bank-account-number")) {
    paymentLines.push("Account Number: " + value("bank-account-number"));
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  const notesLines: string[] = value("notes") ? (doc.splitTextToSize(value("notes"), 85) as string[]) : [];

  if (paymentLines.length > 0 || notesLines.length > 0) {
    y += 16;
    const blockHeight = 6 + Math.max(paymentLines.length, notesLines.length) * 5;
    if (y + blockHeight > PAGE_BOTTOM) {
      doc.addPage();
      y = 20;
    }
    if (paymentLines.length > 0) {
      drawTextBlock(doc, "PAYMENT DETAILS", paymentLines, PAGE_LEFT, y);
    }
    if (notesLines.length > 0) {
      drawTextBlock(doc, "NOTES", notesLines, 110, y);
    }
  }

  // --- Footer: payment message only (no copyright / credit line on the client's invoice) ---
  const paymentMessage = dueDate ? "Please pay by " + formatDateDMY(dueDate) + "." : "Please pay on receipt.";
  doc.setTextColor(120, 120, 120);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(paymentMessage + " Thank you for your business.", 105, 287, { align: "center" });

  return doc;
}
