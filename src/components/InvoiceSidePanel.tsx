// ===== Invoice Settings Panel (right side of the invoice page) =====
// TAX:      Type (On Total / Deducted / Per Item / None) and the rate
// DISCOUNT: Type (None / Percent / Flat Amount) and the amount
// CURRENCY: the invoice currency, shown with its symbol and flag
import { CURRENCIES, findCurrency, gstPresets } from "../lib/currencies.ts";
import { isIndianInvoice } from "../lib/india.ts";
import type { DiscountType, TaxType } from "../types.ts";

const TAX_TYPES: { value: TaxType; label: string }[] = [
  { value: "total", label: "On Total" },
  { value: "deducted", label: "Deducted" },
  { value: "item", label: "Per Item" },
  { value: "none", label: "None" }
];

const DISCOUNT_TYPES: { value: DiscountType; label: string }[] = [
  { value: "none", label: "None" },
  { value: "percent", label: "Percent" },
  { value: "flat", label: "Flat Amount" }
];

const isTaxType = (value: string): value is TaxType => TAX_TYPES.some((type) => type.value === value);
const isDiscountType = (value: string): value is DiscountType => DISCOUNT_TYPES.some((type) => type.value === value);

interface InvoiceSidePanelProps {
  currency: string;
  taxType: TaxType;
  gstRate: string;
  customRate: boolean;          // true = the "Custom…" rate box is showing
  discountType: DiscountType;
  discountValue: string;
  gstError?: string;
  discountError?: string;
  onCurrencyChange: (code: string) => void;
  onTaxTypeChange: (type: TaxType) => void;
  onGstPresetChange: (value: string) => void;  // a preset rate, or "custom"
  onGstRateChange: (value: string) => void;    // typed in the Custom box
  onDiscountTypeChange: (type: DiscountType) => void;
  onDiscountValueChange: (value: string) => void;
}

export default function InvoiceSidePanel(props: InvoiceSidePanelProps) {
  const { currency, taxType, gstRate, customRate, discountType, discountValue, gstError, discountError } = props;
  const selected = findCurrency(currency);
  const showRate = taxType === "total" || taxType === "deducted";

  return (
    <aside className="side-panel" aria-label="Invoice settings">
      {/* ===== TAX ===== */}
      <h2 className="side-heading">Tax</h2>
      <div className="side-row">
        <label htmlFor="tax-type">Type</label>
        <select
          id="tax-type"
          value={taxType}
          onChange={(event) => { if (isTaxType(event.target.value)) props.onTaxTypeChange(event.target.value); }}
        >
          {TAX_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </div>

      {showRate && (
        <>
          <div className="side-row">
            <label htmlFor="gst-rate">Rate</label>
            <select id="gst-rate" value={customRate ? "custom" : gstRate} onChange={(event) => props.onGstPresetChange(event.target.value)}>
              {gstPresets(currency).map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
              <option value="custom">Custom…</option>
            </select>
          </div>
          {customRate && (
            <div className="side-row">
              <label htmlFor="gst-custom">Custom %</label>
              <input
                type="number"
                id="gst-custom"
                className={gstError ? "invalid" : undefined}
                min="0"
                max="100"
                step="0.01"
                value={gstRate}
                onChange={(event) => props.onGstRateChange(event.target.value)}
              />
            </div>
          )}
          {gstError && <div className="field-error side-error">{gstError}</div>}
        </>
      )}

      {/* Short explanation under the tax type */}
      {taxType === "deducted" && (
        <p className="side-hint">
          Taken off the total{isIndianInvoice(currency) ? " (TDS)" : ", e.g. withholding tax"}.
        </p>
      )}
      {taxType === "item" && <p className="side-hint">Set the GST % on each line item.</p>}

      {/* ===== DISCOUNT ===== */}
      <h2 className="side-heading">Discount</h2>
      <div className="side-row">
        <label htmlFor="discount-type">Type</label>
        <select
          id="discount-type"
          value={discountType}
          onChange={(event) => { if (isDiscountType(event.target.value)) props.onDiscountTypeChange(event.target.value); }}
        >
          {DISCOUNT_TYPES.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </div>

      {discountType !== "none" && (
        <div className="side-row">
          <label htmlFor="discount-value">{discountType === "percent" ? "Percent" : "Amount"}</label>
          <div className="input-with-unit">
            {discountType === "flat" && <span className="unit">{selected.symbol}</span>}
            <input
              type="number"
              id="discount-value"
              className={discountError ? "invalid" : undefined}
              min="0"
              max={discountType === "percent" ? "100" : undefined}
              step="0.01"
              value={discountValue}
              onChange={(event) => props.onDiscountValueChange(event.target.value)}
            />
            {discountType === "percent" && <span className="unit">%</span>}
          </div>
        </div>
      )}
      {discountError && <div className="field-error side-error">{discountError}</div>}

      {/* ===== CURRENCY ===== */}
      {/* The box shows code, symbol and flag; an invisible dropdown on top opens the list */}
      <h2 className="side-heading">Currency</h2>
      <div className="currency-box">
        <span className="currency-code-text">{selected.code}</span>
        <span className="currency-symbol">{selected.symbol}</span>
        <img className="currency-flag" src={"/flags/" + selected.flag + ".svg"} alt="" />
        <select aria-label="Currency" value={selected.code} onChange={(event) => props.onCurrencyChange(event.target.value)}>
          {CURRENCIES.map((item) => (
            <option key={item.code} value={item.code}>{item.code} – {item.name} ({item.symbol})</option>
          ))}
        </select>
      </div>
    </aside>
  );
}
