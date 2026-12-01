// ===== Invoices Page (home) =====
// Summary cards, All / Outstanding / Paid filter, search, sort by date, grouped by year,
// click a row to open it, "⋮" menu per invoice.
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppData } from "../context/AppDataContext.tsx";
import { countText, formatCurrencyTotals, formatDateDMY, formatMoney } from "../lib/format.ts";
import type { CurrencyTotals } from "../lib/format.ts";
import { getInvoiceStatus } from "../lib/invoices.ts";
import StatusBadge from "../components/StatusBadge.tsx";
import RowMenu from "../components/RowMenu.tsx";
import type { MenuAction } from "../components/RowMenu.tsx";
import useDocumentTitle from "../hooks/useDocumentTitle.ts";
import type { Invoice } from "../types.ts";

type Filter = "all" | "outstanding" | "paid";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All invoices" },
  { key: "outstanding", label: "Outstanding" },
  { key: "paid", label: "Paid" }
];

// Total amount (per currency) and number of invoices for one summary card
interface Stat {
  totals: CurrencyTotals;
  count: number;
}

// Invoices of one year, with that year's total (per currency)
interface YearGroup {
  year: string;
  totals: CurrencyTotals;
  invoices: Invoice[];
}

// Add an invoice's total to the right currency, e.g. { AUD: 1100 } + $230 NZD
function addAmount(totals: CurrencyTotals, invoice: Invoice): void {
  totals[invoice.currency] = (totals[invoice.currency] ?? 0) + invoice.total;
}

export default function InvoicesPage() {
  useDocumentTitle("Invoices");
  const navigate = useNavigate();
  const { invoices, setInvoiceStatus, deleteInvoice } = useAppData();

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [newestFirst, setNewestFirst] = useState(true);

  // Summary cards: Outstanding (incl. overdue), Overdue and Paid
  const stats = useMemo(() => {
    const result: Record<"outstanding" | "overdue" | "paid", Stat> = {
      outstanding: { totals: {}, count: 0 },
      overdue: { totals: {}, count: 0 },
      paid: { totals: {}, count: 0 }
    };
    invoices.forEach((invoice) => {
      const status = getInvoiceStatus(invoice);
      const bucket = status === "paid" ? result.paid : result.outstanding;
      addAmount(bucket.totals, invoice);
      bucket.count++;
      if (status === "overdue") {
        addAmount(result.overdue.totals, invoice);
        result.overdue.count++;
      }
    });
    return result;
  }, [invoices]);

  // More than one currency used → show the code next to each amount, e.g. "$230.00 NZD"
  const mixedCurrencies = useMemo(() => new Set(invoices.map((invoice) => invoice.currency)).size > 1, [invoices]);

  // Filter + search + sort (by date, then invoice number)
  const visibleInvoices = useMemo(() => {
    const term = search.trim().toLowerCase();
    return invoices
      .filter((invoice) => {
        const status = getInvoiceStatus(invoice);
        if (filter === "outstanding" && status === "paid") return false;
        if (filter === "paid" && status !== "paid") return false;
        return !term || (invoice.clientName + " " + invoice.number).toLowerCase().includes(term);
      })
      .sort((a, b) => {
        const order = a.date.localeCompare(b.date) || a.number.localeCompare(b.number, "en", { numeric: true });
        return newestFirst ? -order : order;
      });
  }, [invoices, filter, search, newestFirst]);

  // Group rows by year, with that year's total
  const years = useMemo(() => {
    const groups: YearGroup[] = [];
    visibleInvoices.forEach((invoice) => {
      const year = invoice.date.slice(0, 4);
      let group = groups.find((item) => item.year === year);
      if (!group) {
        group = { year, totals: {}, invoices: [] };
        groups.push(group);
      }
      addAmount(group.totals, invoice);
      group.invoices.push(invoice);
    });
    return groups;
  }, [visibleInvoices]);

  function openInvoice(id: string) {
    navigate("/invoice?open=" + encodeURIComponent(id));
  }

  function menuActions(invoice: Invoice): MenuAction[] {
    return [
      { label: "Open", onClick: () => openInvoice(invoice.id) },
      { label: "Download PDF", onClick: () => navigate("/invoice?download=" + encodeURIComponent(invoice.id)) },
      {
        label: invoice.status === "paid" ? "Mark as Outstanding" : "Mark as Paid",
        onClick: () => setInvoiceStatus(invoice.id, invoice.status === "paid" ? "outstanding" : "paid")
      },
      {
        label: "Delete",
        danger: true,
        onClick: () => {
          if (window.confirm("Delete invoice " + invoice.number + "? This can't be undone.")) {
            deleteInvoice(invoice.id);
          }
        }
      }
    ];
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Invoices</h1>
          <p className="page-subtitle">Track what's outstanding, overdue and paid.</p>
        </div>
      </div>

      {/* ===== Summary cards ===== */}
      <section className="stats" aria-label="Summary">
        <StatCard label="Outstanding" stat={stats.outstanding} />
        <StatCard label="Overdue" stat={stats.overdue} className="stat-overdue" />
        <StatCard label="Paid" stat={stats.paid} className="stat-paid" />
      </section>

      {/* ===== Invoice list ===== */}
      <section className="card list-card">
        <div className="toolbar">
          <div className="segmented" role="group" aria-label="Filter invoices">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={"segment" + (filter === item.key ? " active" : "")}
                onClick={() => setFilter(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            id="invoice-search"
            placeholder="Search by client or invoice no."
            aria-label="Search invoices"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>

        {visibleInvoices.length > 0 ? (
          // "invoice-list": shown as stacked cards on small screens (see styles.css)
          <table className="invoice-list">
            <thead>
              <tr>
                <th>Invoice</th>
                <th>Client</th>
                <th className="col-date">
                  <button type="button" className="sort-button" title="Sort by date" onClick={() => setNewestFirst(!newestFirst)}>
                    Date {newestFirst ? "▼" : "▲"}
                  </button>
                </th>
                <th>Due Date</th>
                <th>Status</th>
                <th className="col-amount">{filter === "outstanding" ? "Balance Due" : "Amount"}</th>
                <th className="col-action"></th>
              </tr>
            </thead>
            <tbody>
              {years.map((group) => [
                <tr key={"year-" + group.year} className="year-row">
                  <td colSpan={5}>{group.year}</td>
                  <td className="col-amount">{formatCurrencyTotals(group.totals)}</td>
                  <td></td>
                </tr>,
                ...group.invoices.map((invoice) => (
                  <tr key={invoice.id} className="invoice-row" title={"Open " + invoice.number} onClick={() => openInvoice(invoice.id)}>
                    {/* data-label: small label shown before the value on small screens */}
                    <td className="invoice-number">{invoice.number}</td>
                    <td className="col-client">{invoice.clientName}</td>
                    <td className="col-date" data-label="Date">{formatDateDMY(invoice.date)}</td>
                    <td className="col-due" data-label="Due">{invoice.dueDate ? formatDateDMY(invoice.dueDate) : "On Receipt"}</td>
                    <td className="col-status"><StatusBadge status={getInvoiceStatus(invoice)} /></td>
                    <td className="col-amount">
                      {formatMoney(invoice.total, invoice.currency)}
                      {mixedCurrencies && <span className="currency-code"> {invoice.currency}</span>}
                    </td>
                    <td className="col-action">
                      <RowMenu label={"More actions for " + invoice.number} actions={menuActions(invoice)} />
                    </td>
                  </tr>
                ))
              ])}
            </tbody>
          </table>
        ) : (
          <p className="clients-empty">
            {invoices.length === 0
              ? <>No invoices yet. <Link to="/invoice" state={{ fresh: Date.now() }}>Create your first invoice</Link>.</>
              : "No invoices match this filter."}
          </p>
        )}

        <p className="list-note">Invoices are saved here when you click Save or Download Invoice. Click an invoice to open it.</p>
      </section>
    </main>
  );
}

// One summary card, e.g. "OUTSTANDING $3,289.23 – 1 invoice"
function StatCard({ label, stat, className = "" }: { label: string; stat: Stat; className?: string }) {
  return (
    <div className={"stat " + className}>
      <p className="stat-label">{label}</p>
      <p className="stat-value">{formatCurrencyTotals(stat.totals)}</p>
      <p className="stat-note">{countText(stat.count, "invoice", "invoices")}</p>
    </div>
  );
}
