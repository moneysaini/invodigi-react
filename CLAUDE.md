# InvoDigi (React + TypeScript)

## Project Overview
InvoDigi – React port of the HTML InvoEasy app (`../gst-invoice-generator`), with the same features,
look, browser storage keys and PDF layout. GST invoicing for Australia & New Zealand.
No login, no database, no backend. Developed by KiwiNext (https://kiwinext.com/).

## Tech Stack
- **TypeScript** (strict mode) – `.ts` / `.tsx` files only, no `.js` / `.jsx`
- React 18 – **functional components and hooks only** (no class components)
- React Router 7 (`BrowserRouter`), Vite 6, jsPDF 4 (loaded on demand when downloading)
- Browser localStorage for all data
- Deploy: Vercel (`vercel.json` rewrites every address to `index.html`)

## Commands
- `npm run dev` – start at http://localhost:5173
- `npm run typecheck` – `tsc --noEmit`
- `npm run build` – type check, then Vite build to `dist/`

## Structure
- `src/types.ts` – shared types: `SavedDetails`, `Client`, `Invoice`, `InvoiceRecord`,
  `InvoiceForm`, `FormItem`, `Totals`, `FormErrors`, `ValidationResult`, field key unions
- `src/main.tsx` – entry point; `src/App.tsx` – routes + Navbar + Footer
- `src/context/AppDataContext.tsx` – all saved data and actions (`useAppData()`, typed by
  the `AppData` interface): details, clients, invoices, invoice number count,
  clearAllData. State is loaded from localStorage once and saved back in `useEffect`s.
  Old invoices without `currency` get one from their legacy `country` on load.
- `src/pages/` – `InvoicesPage` (/), `InvoicePage` (/invoice), `ClientsPage`, `SettingsPage`
- `src/components/` – `Navbar`, `Footer`, `FormFields` (Field / MetaField / CellInput),
  `RowMenu` (⋮ menu), `StatusBadge`
- `src/hooks/` – `useDocumentTitle`, `useFlash` ("Saved ✓" messages)
- `src/lib/` – plain typed functions, no React: `storage`, `currencies` (currency list, GST
  presets per currency, legacy AU/NZ defaults), `india` (state codes, CGST/SGST/IGST split,
  GSTIN / HSN checks), `rupeeFont` (base64 ₹-only font subset of DejaVu Sans for the PDF),  `format`, `validation`,
  `invoices` (numbers, totals, status), `logo` (resize upload), `pdf` (jsPDF layout)
- `src/styles.css` – same styles as the HTML version + small React additions at the end
- `public/` – `logo.svg` (full logo with name), `logo-icon.svg` (icon: navbar + browser tab),
  `logo-icon-180.png` (iPhone home screen), `flags/` (currency flags). If the logo icon
  changes, regenerate `logo-icon-180.png` from it. The PDF has no copyright / credit line –
  its footer is only the payment message.

## Features
Same as the HTML version (see `../gst-invoice-generator/claude.md`):
Invoices home with summary cards and filters, Create / Edit Invoice with validation,
Save and Download PDF, Clients, Settings with Clear all saved data,
logo upload, INV0001 numbering, DD/MM/YYYY dates, $100,000.00 format.

Differences from the HTML version: no AU / NZ country switch. The invoice page has a settings
panel on the right (`components/InvoiceSidePanel`): TAX type (On Total / Deducted / Per Item /
None) + rate (presets or Custom…), DISCOUNT (None / Percent / Flat Amount, taken off the
subtotal before tax), CURRENCY (with flag from `public/flags/`, MIT flag-icons). Currency, tax
type and GST rate are remembered for the next invoice in the saved details. Per Item adds a
GST % column to the line items; Deducted takes the tax off the total (TDS for INR).
Totals logic: `calculateTotals` / `summaryLines` / `isTaxInvoice` in `lib/invoices.ts`. One client list and one invoice list; summary and year totals
are added up per currency. Tax ID and BSB are generic optional fields (no ABN / NZ checks).

India (when the invoice currency is INR): GST presets 0 / 5 / 18 / 40%, Tax ID becomes GSTIN
(format-checked; seller GSTIN required when GST > 0), seller State + Place of Supply
(required) decide CGST + SGST/UTGST (same state) or IGST (different state), HSN / SAC column
on line items, BSB box becomes IFSC Code, amounts use lakh grouping (₹1,00,000.00).
The PDF draws the ₹ sign with the small `rupeeFont`, everything else stays Helvetica.

## Rules
- TypeScript only, strict mode; `npm run typecheck` must pass – avoid `any`
- Functional components + hooks only; keep logic that isn't UI in `src/lib/`
- Keep code simple – add comments in English
- Same localStorage keys as the HTML version; data shapes only add fields
  (`currency`, `gstRate`), so older saved data still loads
- Responsive: desktop look stays the same; `@media` rules at the end of `styles.css`
  (1000px fluid width, 900px navbar wraps, 720px phone layout – tables become stacked
  cards using `data-label` attributes on the cells)
