// ===== Create / Edit Invoice Page =====
// The invoice form: logo, number and dates, From / Bill To, line items, GST and totals,
// payment details and notes, validation, Save and Download PDF.
//
// Links from other pages:
//   /invoice?open=ID      → load that saved invoice
//   /invoice?download=ID  → load it and download the PDF straight away
//   /invoice?client=ID    → new invoice for that client
import { useEffect, useMemo, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { useAppData } from "../context/AppDataContext.tsx";
import { formatMoney, getTodayDate, makeId } from "../lib/format.ts";
import { calculateTotals, isTaxInvoice, itemAmount, summaryLines } from "../lib/invoices.ts";
import { gstPresets, legacyCurrency, legacyGstRate } from "../lib/currencies.ts";
import { INDIAN_STATES, findState, isIndianInvoice } from "../lib/india.ts";
import { FIELD_CHECKS, checkField, checkGstRate, taxIdLabel, validateInvoice } from "../lib/validation.ts";
import { readLogoFile } from "../lib/logo.ts";
import { CellInput, Field, MetaField, SelectField } from "../components/FormFields.tsx";
import InvoiceSidePanel from "../components/InvoiceSidePanel.tsx";
import useDocumentTitle from "../hooks/useDocumentTitle.ts";
import useFlash from "../hooks/useFlash.ts";
import type {
  ClientData, ClientFieldKey, DiscountType, FormErrors, FormItem, InvoiceFieldKey, InvoiceForm, SavedFieldKey, TaxType
} from "../types.ts";

// Fields that stay the same from one invoice to the next (saved with the business details)
const SAVED_KEYS: SavedFieldKey[] = [
  "seller-name", "seller-address", "seller-email", "seller-phone", "seller-abn", "seller-state",
  "bank-account-name", "bank-bsb", "bank-account-number", "notes"
];

// Each client detail and its Bill To field
const CLIENT_KEYS: Record<keyof ClientData, ClientFieldKey> = {
  name: "client-name",
  address: "client-address",
  email: "client-email",
  phone: "client-phone",
  taxId: "client-abn"
};

// Form fields stored with each invoice (so it can be reopened exactly as it was)
const INVOICE_FIELDS: InvoiceFieldKey[] = [
  "invoice-number", "invoice-date", "due-date",
  "seller-name", "seller-address", "seller-email", "seller-phone", "seller-abn", "seller-state",
  "client-name", "client-address", "client-email", "client-phone", "client-abn", "place-of-supply",
  "bank-account-name", "bank-bsb", "bank-account-number", "notes"
];

// Indian states for the State / Place of Supply dropdowns, e.g. "Delhi (07)"
const STATE_OPTIONS = INDIAN_STATES.map((state) => ({ value: state.code, label: state.name + " (" + state.code + ")" }));

const NO_ERRORS: FormErrors = { fields: {}, items: {} };

// An empty line item (rate starts empty, quantity 1, its GST % = the invoice's GST rate)
function newItem(taxRate: string): FormItem {
  return { id: makeId(), service: "", hsn: "", rate: "", qty: "1", taxRate };
}

// True for the fields saved with the business details
function isSavedKey(id: string): id is SavedFieldKey {
  return (SAVED_KEYS as string[]).includes(id);
}

export default function InvoicePage() {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    details, updateDetails,
    clients, findClient, upsertClient,
    findInvoice, saveInvoice, getNextInvoiceNumber, rememberInvoiceNumber
  } = useAppData();

  const [form, setForm] = useState<InvoiceForm | null>(null); // all form values (null until set up)
  const [errors, setErrors] = useState<FormErrors>(NO_ERRORS); // red messages per field / line item
  const [errorSummary, setErrorSummary] = useState("");
  const [scrollToError, setScrollToError] = useState(0);
  const [savedNumber, setSavedNumber] = useState<string | null>(null); // invoice number once saved / opened
  const [pickerValue, setPickerValue] = useState("");                   // "Choose a saved client" dropdown
  const [pendingDownload, setPendingDownload] = useState(false);
  const [savedVisible, flashSaved] = useFlash(2500);
  const [clientSavedVisible, flashClientSaved] = useFlash(2000);
  const [customRate, setCustomRate] = useState(false); // true = "Custom…" GST rate box is showing
  const formRef = useRef<HTMLDivElement>(null);

  useDocumentTitle(savedNumber ? "Invoice " + savedNumber : "New Invoice");

  // ===== Set up the form: new invoice, or one opened from a link =====
  // Runs on every visit to this page (including "+ New Invoice" while already here)
  useEffect(() => {
    const next = {
      "invoice-number": getNextInvoiceNumber(),
      "invoice-date": getTodayDate(),
      "due-date": "",            // blank = payment due on receipt
      "place-of-supply": "",     // Indian invoices only
      // Currency, tax type and GST rate: the ones used last time (older saved data: from its country)
      currency: details.currency ?? legacyCurrency(details.country),
      taxType: details.taxType ?? "total",
      gstRate: details.gstRate ?? legacyGstRate(details.country),
      discountType: "none",
      discountValue: "",
      items: []
    } as unknown as InvoiceForm;
    next.items = [newItem(next.gstRate)];
    Object.values(CLIENT_KEYS).forEach((id) => { next[id] = ""; });
    SAVED_KEYS.forEach((id) => { next[id] = details[id] ?? ""; });

    let number: string | null = null;
    let picker = "";

    // ?open=ID or ?download=ID → load a saved invoice
    const openId = searchParams.get("open") ?? searchParams.get("download");
    const invoice = openId ? findInvoice(openId) : null;
    if (invoice) {
      INVOICE_FIELDS.forEach((id) => { next[id] = invoice.fields?.[id] ?? ""; });
      next.currency = invoice.currency;
      next.gstRate = String(invoice.gstRate);
      // Older invoices have no tax type / discount: GST on the total, no discount
      next.taxType = invoice.taxType ?? "total";
      next.discountType = invoice.discountType ?? "none";
      next.discountValue = invoice.discountValue === undefined ? "" : String(invoice.discountValue);
      next.items = invoice.items.length
        ? invoice.items.map((item) => ({
            id: makeId(),
            service: item.service ?? "",
            hsn: item.hsn ?? "",
            rate: item.rate === undefined ? "" : String(item.rate),
            qty: item.qty === undefined ? "1" : String(item.qty),
            taxRate: String(item.taxRate ?? invoice.gstRate)
          }))
        : [newItem(next.gstRate)];
      number = invoice.number;
      if (searchParams.get("download")) {
        setPendingDownload(true);
      }
    }

    // ?client=ID → put that client in Bill To
    const client = findClient(searchParams.get("client"));
    if (client) {
      (Object.keys(CLIENT_KEYS) as (keyof ClientData)[]).forEach((key) => { next[CLIENT_KEYS[key]] = client[key] ?? ""; });
      picker = client.id;
    }

    setForm(next);
    setCustomRate(!gstPresets(next.currency).includes(next.gstRate)); // e.g. 12.5% shows the Custom box
    setErrors(NO_ERRORS);
    setErrorSummary("");
    setSavedNumber(number);
    setPickerValue(picker);

    // Remove ?open / ?download / ?client from the address so a refresh doesn't repeat it
    if (location.search) {
      window.history.replaceState(window.history.state, "", location.pathname);
    }
  }, [location.key]); // eslint-disable-line react-hooks/exhaustive-deps

  // ===== Totals (recalculated whenever items, tax or discount change) =====
  const totals = useMemo(
    () => calculateTotals(form ?? { items: [], taxType: "none", gstRate: 0, discountType: "none", discountValue: 0 }),
    [form]
  );

  // ===== Validation =====
  // While errors are showing, re-check them on every change so they disappear once fixed
  useEffect(() => {
    if (!form) {
      return;
    }
    const shownFields = Object.keys(errors.fields) as InvoiceFieldKey[];
    const shownItems = Object.keys(errors.items);
    if (!shownFields.length && !shownItems.length && !errors.gstRate && !errors.discount) {
      return;
    }
    const fresh = validateInvoice(form);
    const next: FormErrors = { fields: {}, items: {} };
    shownFields.forEach((id) => { if (fresh.fields[id]) next.fields[id] = fresh.fields[id]; });
    shownItems.forEach((id) => { if (fresh.items[id]) next.items[id] = fresh.items[id]; });
    if (errors.gstRate && fresh.gstRate) {
      next.gstRate = fresh.gstRate;
    }
    if (errors.discount && fresh.discount) {
      next.discount = fresh.discount;
    }
    if (JSON.stringify(next) !== JSON.stringify(errors)) {
      setErrors(next);
    }
    if (!Object.keys(next.fields).length && !Object.keys(next.items).length && !next.gstRate && !next.discount) {
      setErrorSummary("");
    }
  }, [form]); // eslint-disable-line react-hooks/exhaustive-deps

  // Take the user to the first problem
  useEffect(() => {
    if (!scrollToError || !formRef.current) {
      return;
    }
    const firstInvalid = formRef.current.querySelector<HTMLElement>(".invalid");
    if (firstInvalid) {
      firstInvalid.scrollIntoView({ behavior: "smooth", block: "center" });
      firstInvalid.focus({ preventScroll: true });
    }
  }, [scrollToError]);

  // "Download PDF" from the Invoices page: download once the invoice has loaded
  useEffect(() => {
    if (pendingDownload && form) {
      setPendingDownload(false);
      void handleDownload();
    }
  }, [pendingDownload, form]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) {
    return null;
  }
  // From here on the form is always set up
  const currentForm: InvoiceForm = form;

  // Check one field when the user leaves it
  function validateOne(id: InvoiceFieldKey) {
    const message = checkField(id, currentForm);
    setErrors((current) => {
      const fields = { ...current.fields };
      if (message) {
        fields[id] = message;
      } else {
        delete fields[id];
      }
      return { ...current, fields };
    });
  }

  // Check everything before saving / downloading. Returns true if the invoice is ready.
  function validateAll(): boolean {
    const result = validateInvoice(currentForm);
    setErrors({ fields: result.fields, items: result.items, gstRate: result.gstRate, discount: result.discount });
    if (result.count === 0) {
      setErrorSummary("");
      return true;
    }
    setErrorSummary(result.count === 1 ? "Please fix the highlighted field." : "Please fix " + result.count + " highlighted fields.");
    setScrollToError(Date.now());
    return false;
  }

  // ===== Changing values =====
  function setField(id: InvoiceFieldKey | "gstRate" | "currency" | "discountValue", value: string) {
    setForm((current) => (current ? { ...current, [id]: value } : current));
    // Business details, bank details, notes, currency and GST rate are remembered for the next invoice
    // (a half-typed custom GST rate such as "" or "120" is not remembered)
    if (isSavedKey(id) || id === "currency" || (id === "gstRate" && !checkGstRate(value))) {
      updateDetails({ [id]: value });
    }
  }

  // Currency changed: each currency has its own GST presets (INR: 0 / 5 / 18 / 40%),
  // so a rate that isn't one of them is shown in the Custom box
  function pickCurrency(value: string) {
    setField("currency", value);
    setCustomRate(!gstPresets(value).includes(currentForm.gstRate));
  }

  // Tax type (On Total / Deducted / Per Item / None) – remembered for the next invoice
  function pickTaxType(taxType: TaxType) {
    setForm((current) => (current ? { ...current, taxType } : current));
    updateDetails({ taxType });
  }

  // Discount type (None / Percent / Flat Amount) – this invoice only
  function pickDiscountType(discountType: DiscountType) {
    setForm((current) => (current ? { ...current, discountType } : current));
  }

  // GST rate dropdown: a preset (e.g. 0% / 10% / 15%), or "custom" to type any rate
  function pickGstRate(value: string) {
    if (value === "custom") {
      setCustomRate(true); // keep the current rate in the box, ready to change
      return;
    }
    setCustomRate(false);
    setField("gstRate", value);
  }

  // Props for a form field: value, change, check on leaving, error message
  function fieldProps(id: InvoiceFieldKey) {
    return {
      id,
      value: currentForm[id],
      error: errors.fields[id],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setField(id, event.target.value),
      onBlur: FIELD_CHECKS[id] ? () => validateOne(id) : undefined
    };
  }

  // Props for a dropdown field (State, Place of Supply)
  function selectProps(id: InvoiceFieldKey) {
    return {
      id,
      value: currentForm[id],
      error: errors.fields[id],
      onChange: (event: ChangeEvent<HTMLSelectElement>) => setField(id, event.target.value),
      onBlur: () => validateOne(id)
    };
  }

  // ----- Line items -----
  function updateItem(itemId: string, key: "service" | "hsn" | "rate" | "qty" | "taxRate", value: string) {
    setForm((current) => current && {
      ...current,
      items: current.items.map((item) => (item.id === itemId ? { ...item, [key]: value } : item))
    });
  }

  function addItem() {
    setForm((current) => current && { ...current, items: [...current.items, newItem(current.gstRate)] });
  }

  // Remove a row, but always keep at least one
  function removeItem(itemId: string) {
    setForm((current) =>
      current && current.items.length > 1
        ? { ...current, items: current.items.filter((item) => item.id !== itemId) }
        : current
    );
  }

  // ----- Logo (saved with the business details, also printed on the PDF) -----
  async function handleLogoFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = ""; // allow choosing the same file again later
    if (!file) {
      return;
    }
    try {
      updateDetails({ logo: await readLogoFile(file) });
    } catch {
      window.alert("Sorry, that image could not be read. Please try a PNG or JPG file.");
    }
  }

  // ----- Bill To: saved client picker -----
  function pickClient(id: string) {
    setPickerValue(id);
    const client = findClient(id);
    if (client) {
      setForm((current) => {
        if (!current) {
          return current;
        }
        const next = { ...current };
        (Object.keys(CLIENT_KEYS) as (keyof ClientData)[]).forEach((key) => { next[CLIENT_KEYS[key]] = client[key] ?? ""; });
        // Indian client with a GSTIN: its first 2 digits are the state → Place of Supply
        const gstinState = findState((client.taxId ?? "").slice(0, 2));
        if (isIndianInvoice(next.currency) && gstinState) {
          next["place-of-supply"] = gstinState.code;
        }
        return next;
      });
    }
  }

  // "Save as client": save the client typed in Bill To (matched by name, so no duplicates)
  function saveAsClient() {
    const ids = Object.values(CLIENT_KEYS);
    const found: Partial<Record<ClientFieldKey, string>> = {};
    ids.forEach((id) => {
      const message = checkField(id, currentForm);
      if (message) {
        found[id] = message;
      }
    });
    setErrors((current) => {
      const fields = { ...current.fields };
      ids.forEach((id) => {
        if (found[id]) fields[id] = found[id];
        else delete fields[id];
      });
      return { ...current, fields };
    });
    if (Object.keys(found).length) {
      return;
    }
    const data: ClientData = { name: "", address: "", email: "", phone: "", taxId: "" };
    (Object.keys(CLIENT_KEYS) as (keyof ClientData)[]).forEach((key) => { data[key] = currentForm[CLIENT_KEYS[key]].trim(); });
    const client = upsertClient(data, null);
    setPickerValue(client.id);
    flashClientSaved();
  }

  // ===== Save / Download =====
  // Add this invoice to the Invoices list, or update it if the same number was saved before
  function saveRecord() {
    const fields: Partial<Record<InvoiceFieldKey, string>> = {};
    INVOICE_FIELDS.forEach((id) => { fields[id] = currentForm[id]; });
    const number = currentForm["invoice-number"].trim();

    saveInvoice({
      number,
      currency: currentForm.currency,
      date: currentForm["invoice-date"],
      dueDate: currentForm["due-date"],
      clientName: currentForm["client-name"].trim(),
      total: totals.grandTotal,
      gstRate: parseFloat(currentForm.gstRate) || 0,
      taxType: currentForm.taxType,
      discountType: currentForm.discountType,
      discountValue: parseFloat(currentForm.discountValue) || 0,
      fields,
      // Completely empty rows are left out
      items: currentForm.items
        .filter((item) => item.service.trim() !== "" || itemAmount(item) !== 0)
        .map((item) => ({
          service: item.service.trim(),
          hsn: item.hsn.trim(),
          rate: parseFloat(item.rate) || 0,
          qty: parseFloat(item.qty) || 0,
          amount: itemAmount(item),
          taxRate: parseFloat(item.taxRate) || 0
        }))
    });
    rememberInvoiceNumber(number); // so the next invoice gets the next number
    setSavedNumber(number);
  }

  // "Save": check the form and save the invoice without downloading a PDF
  function handleSave() {
    if (validateAll()) {
      saveRecord();
      flashSaved();
    }
  }

  // "Download Invoice": check, build the PDF, download it, and save the invoice.
  // The PDF code (jsPDF) is loaded only when needed, so the app opens faster.
  async function handleDownload() {
    if (!validateAll()) {
      return;
    }
    saveRecord();
    const { buildInvoicePdf } = await import("../lib/pdf.ts");
    const doc = buildInvoicePdf({ form: currentForm, items: currentForm.items, totals, logo: details.logo ?? null });
    doc.save((currentForm["invoice-number"].trim() || "invoice") + ".pdf");
  }

  const logo = details.logo;
  const title = savedNumber ? "Invoice " + savedNumber : "New Invoice";
  const currency = currentForm.currency;
  const india = isIndianInvoice(currency); // GSTIN, State, Place of Supply, HSN / SAC, CGST + SGST / IGST
  const perItemTax = currentForm.taxType === "item";
  // Discount, GST (or CGST + SGST / IGST, or tax deducted) lines between Subtotal and Grand Total
  const extraLines = summaryLines(
    totals, currentForm.discountType, currentForm.discountValue,
    currency, currentForm["seller-state"], currentForm["place-of-supply"]
  );

  return (
    <main className="page page-wide">
      <div className="page-header">
        <div>
          <Link className="back-link" to="/">← All invoices</Link>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">Fill in the details – GST is calculated automatically.</p>
        </div>
      </div>

      {/* Invoice (left) and settings panel (right) */}
      <div className="invoice-layout">
      <div className="invoice" ref={formRef}>

        {/* ===== Header: logo (left), title + invoice number + dates (right) ===== */}
        <header className="invoice-header">
          <div>
            {/* Click the box to upload a logo (it is also added to the PDF) */}
            <label className={"logo-placeholder" + (logo ? " has-logo" : "")} htmlFor="logo-file">
              {logo ? <img src={logo.dataUrl} alt="Company logo" /> : <span>+ Upload Logo</span>}
            </label>
            <input type="file" id="logo-file" accept="image/png, image/jpeg, image/svg+xml, image/webp" onChange={handleLogoFile} />
            {logo && (
              <button type="button" className="text-button" onClick={() => updateDetails({ logo: null })}>Remove logo</button>
            )}
          </div>

          <div className="invoice-meta">
            {/* Invoices that include GST must be titled "Tax Invoice" */}
            <h2 className="invoice-title">{isTaxInvoice(totals) ? "TAX INVOICE" : "INVOICE"}</h2>
            <MetaField label="Invoice No." type="text" {...fieldProps("invoice-number")} />
            <MetaField label="Date" type="date" {...fieldProps("invoice-date")} />
            <MetaField label="Due Date" type="date" {...fieldProps("due-date")} />
          </div>
        </header>

        {/* ===== Seller (left) and Client (right) ===== */}
        <div className="parties">
          <section>
            <h2 className="section-heading">From</h2>
            <Field label="Business Name" {...fieldProps("seller-name")} />
            <Field label="Address" multiline {...fieldProps("seller-address")} />
            <Field label="Email" type="email" {...fieldProps("seller-email")} />
            <Field label="Phone Number" type="tel" {...fieldProps("seller-phone")} />
            <Field label={taxIdLabel(currency)} {...fieldProps("seller-abn")} />
            {india && (
              <SelectField label="State" placeholder="Choose your state…" options={STATE_OPTIONS} {...selectProps("seller-state")} />
            )}
          </section>

          <section>
            <h2 className="section-heading">Bill To</h2>

            {/* Pick a saved client, or save the one typed below */}
            <div className="saved-clients">
              <select
                aria-label="Choose a saved client"
                value={pickerValue}
                disabled={clients.length === 0}
                onChange={(event) => pickClient(event.target.value)}
              >
                <option value="">{clients.length ? "Choose a saved client…" : "No saved clients yet"}</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>{client.name}</option>
                ))}
              </select>
              <button type="button" className="text-button" onClick={saveAsClient}>Save as client</button>
              {clientSavedVisible && <span className="client-status">Saved ✓</span>}
            </div>

            <Field label="Client Name" {...fieldProps("client-name")} />
            <Field label="Address" multiline {...fieldProps("client-address")} />
            <Field label="Email" type="email" {...fieldProps("client-email")} />
            <Field label="Phone Number" type="tel" {...fieldProps("client-phone")} />
            <Field label={taxIdLabel(currency)} {...fieldProps("client-abn")} />
            {india && (
              // Same state as yours → CGST + SGST; a different state → IGST
              <SelectField label="Place of Supply" placeholder="Choose a state…" options={STATE_OPTIONS} {...selectProps("place-of-supply")} />
            )}
          </section>
        </div>

        {/* ===== Line Items ===== */}
        <section>
          {/* "items-table": each row becomes a small stacked card on small screens */}
          <table className="items-table">
            <thead>
              <tr>
                <th>Service Description</th>
                {india && <th className="col-hsn">HSN / SAC</th>}
                <th className="col-rate">Rate</th>
                <th className="col-qty">Quantity</th>
                {perItemTax && <th className="col-tax">GST %</th>}
                <th className="col-amount">Amount</th>
                <th className="col-action"></th>
              </tr>
            </thead>
            <tbody>
              {currentForm.items.map((item) => {
                const itemErrors = errors.items[item.id];
                return (
                  <tr key={item.id} className="item-row">
                    {/* data-label: field name shown above the box on small screens */}
                    <td className="col-service" data-label="Service Description">
                      <CellInput
                        type="text"
                        className="item-service"
                        placeholder="e.g. Website design"
                        aria-label="Service description"
                        value={item.service}
                        error={itemErrors?.service}
                        onChange={(event) => updateItem(item.id, "service", event.target.value)}
                      />
                    </td>
                    {india && (
                      <td className="col-hsn" data-label="HSN / SAC">
                        <CellInput
                          type="text"
                          inputMode="numeric"
                          className="item-hsn"
                          placeholder="e.g. 998314"
                          aria-label="HSN / SAC code"
                          value={item.hsn}
                          error={itemErrors?.hsn}
                          onChange={(event) => updateItem(item.id, "hsn", event.target.value)}
                        />
                      </td>
                    )}
                    <td className="col-rate" data-label="Rate">
                      <CellInput
                        type="number"
                        className="item-rate"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        aria-label="Rate"
                        value={item.rate}
                        error={itemErrors?.rate}
                        onChange={(event) => updateItem(item.id, "rate", event.target.value)}
                      />
                    </td>
                    <td className="col-qty" data-label="Quantity">
                      <CellInput
                        type="number"
                        className="item-qty"
                        min="0"
                        aria-label="Quantity"
                        value={item.qty}
                        error={itemErrors?.qty}
                        onChange={(event) => updateItem(item.id, "qty", event.target.value)}
                      />
                    </td>
                    {perItemTax && (
                      // This item's GST rate; the list suggests the usual rates for the currency
                      <td className="col-tax" data-label="GST %">
                        <CellInput
                          type="number"
                          className="item-tax"
                          min="0"
                          max="100"
                          step="0.01"
                          list="gst-rate-options"
                          aria-label="GST rate (%)"
                          value={item.taxRate}
                          error={itemErrors?.taxRate}
                          onChange={(event) => updateItem(item.id, "taxRate", event.target.value)}
                        />
                      </td>
                    )}
                    {/* Amount = Rate x Quantity */}
                    <td className="col-amount" data-label="Amount"><span className="item-amount">{formatMoney(itemAmount(item), currentForm.currency)}</span></td>
                    <td className="col-action">
                      <button type="button" className="remove-row" aria-label="Remove row" title="Remove row" onClick={() => removeItem(item.id)}>
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {/* Suggested rates for the "GST %" boxes (any rate can still be typed) */}
          <datalist id="gst-rate-options">
            {gstPresets(currency).map((rate) => <option key={rate} value={rate} />)}
          </datalist>
          <button type="button" className="button-outline" id="add-row" onClick={addItem}>+ Add Row</button>
        </section>

        {/* ===== Totals (tax, discount and currency are set in the panel on the right) ===== */}
        <section className="totals">
          <div className="totals-row">
            <span>Subtotal</span>
            <span>{formatMoney(totals.subtotal, currency)}</span>
          </div>
          {/* Discount, then "GST (10%)" – or for India "CGST (9%)" + "SGST (9%)" / "IGST (18%)" */}
          {extraLines.map((line) => (
            <div className="totals-row" key={line.label}>
              <span>{line.label}</span>
              <span>{line.amount < 0 ? "−" + formatMoney(-line.amount, currency) : formatMoney(line.amount, currency)}</span>
            </div>
          ))}
          <div className="totals-row grand-total">
            <span>Grand Total ({currentForm.currency})</span>
            <span>{formatMoney(totals.grandTotal, currentForm.currency)}</span>
          </div>
        </section>

        {/* ===== Payment Details (left) and Notes (right) ===== */}
        <div className="extra">
          <section>
            <h2 className="section-heading">Payment Details</h2>
            <Field label="Account Name" {...fieldProps("bank-account-name")} />
            <div className="bank-grid">
              {/* BSB is optional (Australian accounts have one); on Indian invoices this box is the IFSC code */}
              <div>
                {india
                  ? <Field label="IFSC Code" placeholder="HDFC0000123" {...fieldProps("bank-bsb")} />
                  : <Field label="BSB (optional)" placeholder="123-456" {...fieldProps("bank-bsb")} />}
              </div>
              <div>
                <Field label="Account Number" placeholder="12345678" {...fieldProps("bank-account-number")} />
              </div>
            </div>
          </section>

          <section>
            <h2 className="section-heading">Notes</h2>
            <Field
              label="Payment terms or a message for your client"
              multiline
              placeholder="e.g. Please pay within 14 days. Thank you for your business!"
              {...fieldProps("notes")}
            />
          </section>
        </div>

        {/* ===== Save / Download ===== */}
        <div className="actions">
          <div>
            <span className="saved-hint">Your business details, bank details, notes, logo, clients and invoices are saved in this browser.</span>
          </div>
          <div className="actions-right">
            {errorSummary && <span className="error-summary">{errorSummary}</span>}
            {savedVisible && <span className="client-status">Saved ✓</span>}
            {/* Save without downloading (the invoice appears on the Invoices page) */}
            <button type="button" className="button-outline" id="save-invoice" onClick={handleSave}>Save</button>
            <button type="button" id="download-pdf" onClick={() => void handleDownload()}>Download Invoice</button>
          </div>
        </div>
      </div>

      {/* ===== Right side: Tax, Discount, Currency ===== */}
      <InvoiceSidePanel
        currency={currency}
        taxType={currentForm.taxType}
        gstRate={currentForm.gstRate}
        customRate={customRate}
        discountType={currentForm.discountType}
        discountValue={currentForm.discountValue}
        gstError={errors.gstRate}
        discountError={errors.discount}
        onCurrencyChange={pickCurrency}
        onTaxTypeChange={pickTaxType}
        onGstPresetChange={pickGstRate}
        onGstRateChange={(value) => setField("gstRate", value)}
        onDiscountTypeChange={pickDiscountType}
        onDiscountValueChange={(value) => setField("discountValue", value)}
      />
      </div>
    </main>
  );
}
