// ===== Browser Storage =====
// Everything is saved in the browser (localStorage) – there is no server.
// The keys are the same as the HTML version of InvoEasy.
// Wrapped in try/catch because some browsers block storage (e.g. private mode).

export const STORAGE_KEYS = {
  details: "gstInvoice.savedDetails",          // business details, bank, notes, logo, country
  lastInvoice: "gstInvoice.lastInvoiceNumber", // e.g. "INV0007"
  clients: "gstInvoice.clients",               // saved clients
  invoices: "gstInvoice.invoices"              // saved invoices
} as const;

export function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function storageSet(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function storageRemove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to do
  }
}

// Read saved JSON (null if missing or broken)
export function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(storageGet(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}

// Save as JSON. Returns false if the browser refused (e.g. storage full)
export function writeJson(key: string, value: unknown): boolean {
  return storageSet(key, JSON.stringify(value));
}
