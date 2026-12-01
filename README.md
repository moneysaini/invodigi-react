# InvoDigi (React + TypeScript)

Simple, professional GST invoicing for Australia and New Zealand freelancers – the React
version of the HTML InvoEasy app, with the same features. Written in TypeScript (strict mode).

## Run it on your computer
Needs Node.js 18 or newer.

```bash
npm install      # first time only
npm run dev      # opens at http://localhost:5173
```

## Check types and build for publishing
```bash
npm run typecheck  # TypeScript check only
npm run build      # type check + creates the dist/ folder
npm run preview    # check the built site at http://localhost:4173
```

Deploy to Vercel: import the folder; Vercel detects Vite automatically.
`vercel.json` sends every address to `index.html`, so refreshing `/clients` or `/invoice` works.

## Pages
| Address | Page |
|---|---|
| `/` | Invoices – summary cards, All / Outstanding / Paid, search, sort, ⋮ menu |
| `/invoice` | Create / Edit Invoice (`?open=ID`, `?download=ID`, `?client=ID`) |
| `/clients` | Clients – add, edit, delete, New Invoice for a client |
| `/settings` | Your data summary and Clear all saved data |

## Data
Everything is saved in the browser (localStorage), using the same keys as the HTML version
(`gstInvoice.savedDetails`, `gstInvoice.clients`, `gstInvoice.invoices`,
`gstInvoice.lastInvoiceNumber`). Browsers keep data separately per web address, so the React
and HTML versions don't share data unless they run at the same address.
"# invodigi" 
