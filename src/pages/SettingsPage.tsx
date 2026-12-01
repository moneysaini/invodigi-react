// ===== Settings Page =====
// "Your data" summary and a Danger zone with "Clear all saved data"
import { useNavigate } from "react-router-dom";
import { useAppData } from "../context/AppDataContext.tsx";
import { STORAGE_KEYS, storageGet } from "../lib/storage.ts";
import { countText } from "../lib/format.ts";
import useDocumentTitle from "../hooks/useDocumentTitle.ts";

// "3 invoices", or "None"
function describeCount(count: number, singular: string, plural: string): string {
  return count === 0 ? "None" : countText(count, singular, plural);
}

// Rough size of everything saved (each character ≈ 2 bytes in browser storage)
function storageUsed(): string {
  let characters = 0;
  Object.values(STORAGE_KEYS).forEach((key) => {
    characters += (storageGet(key) ?? "").length;
  });
  const kilobytes = (characters * 2) / 1024;
  return kilobytes < 0.1 ? "Nothing saved" : kilobytes.toFixed(1) + " KB of about 5,000 KB";
}

export default function SettingsPage() {
  useDocumentTitle("Settings");
  const navigate = useNavigate();
  const { details, invoices, clients, lastInvoiceNumber, clearAllData } = useAppData();

  // Complete reset: asks first, deletes everything, then shows the empty Invoices page
  function handleClearAll() {
    const message =
      "This deletes EVERYTHING saved in this browser:\n\n" +
      "• your business details, bank details, notes and logo\n" +
      "• all saved clients\n" +
      "• all invoices\n" +
      "• the invoice number count (next invoice will be INV0001)\n\n" +
      "This can't be undone. Continue?";
    if (window.confirm(message)) {
      clearAllData();
      navigate("/");
    }
  }

  const rows: [string, string][] = [
    ["Business details", details["seller-name"] || "Not saved yet"],
    ["Logo", details.logo ? "Uploaded" : "None"],
    ["Invoices", describeCount(invoices.length, "invoice", "invoices")],
    ["Clients", describeCount(clients.length, "client", "clients")],
    ["Last invoice number", lastInvoiceNumber || "None yet"],
    ["Storage used", storageUsed()]
  ];

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">Manage the data InvoDigi keeps in this browser.</p>
        </div>
      </div>

      {/* ===== What is saved ===== */}
      <section className="card settings-card">
        <h2 className="settings-heading">Your data</h2>
        <p className="settings-text">
          Everything is saved in this browser on this device only – nothing is sent to a server.
          Another browser or computer starts empty, and clearing your browsing data also deletes it.
        </p>
        <dl className="data-list">
          {rows.map(([label, value]) => (
            <div className="data-row" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ===== Danger zone ===== */}
      <section className="card settings-card danger-zone">
        <h2 className="settings-heading">Danger zone</h2>
        <div className="danger-row">
          <p className="settings-text">
            <strong>Clear all saved data.</strong> Permanently deletes your business details, bank details,
            notes, logo, all clients and all invoices, and restarts
            invoice numbers at INV0001. Download any invoices you need first – this can't be undone.
          </p>
          <button type="button" className="button-danger" onClick={handleClearAll}>Clear all saved data</button>
        </div>
      </section>
    </main>
  );
}
