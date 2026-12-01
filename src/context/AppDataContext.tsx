// ===== App Data (shared by every page) =====
// Holds business details, clients, invoices and the invoice number count.
// Everything is loaded from the browser (localStorage) on start and saved back automatically
// whenever it changes. Pages use it with: const { invoices, saveInvoice, ... } = useAppData();
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { STORAGE_KEYS, readJson, storageGet, storageRemove, storageSet, writeJson } from "../lib/storage.ts";
import { legacyCurrency } from "../lib/currencies.ts";
import { makeId } from "../lib/format.ts";
import { getInvoiceSequence, nextInvoiceNumber } from "../lib/invoices.ts";
import type { Client, ClientData, Invoice, InvoiceRecord, InvoiceStatus, SavedDetails } from "../types.ts";

// Everything the pages can read and do
export interface AppData {
  details: SavedDetails;
  updateDetails: (changes: Partial<SavedDetails>) => void;

  clients: Client[];                        // sorted A–Z
  findClient: (id: string | null) => Client | null;
  upsertClient: (data: ClientData, id: string | null) => Client;
  deleteClient: (id: string) => void;

  invoices: Invoice[];
  findInvoice: (id: string | null) => Invoice | null;
  saveInvoice: (record: InvoiceRecord) => Invoice;
  setInvoiceStatus: (id: string, status: InvoiceStatus) => void;
  deleteInvoice: (id: string) => void;

  lastInvoiceNumber: string | null;
  getNextInvoiceNumber: () => string;
  rememberInvoiceNumber: (invoiceNumber: string) => void;

  clearAllData: () => void;
}

const AppDataContext = createContext<AppData | null>(null);

// Invoices saved before each invoice had its own currency: use the old country's currency
// (Australia → AUD, New Zealand → NZD)
function withCurrency(invoice: Invoice): Invoice {
  return invoice.currency ? invoice : { ...invoice, currency: legacyCurrency(invoice.country) };
}

// Sort clients A–Z by name
function sortByName(list: Client[]): Client[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

export function AppDataProvider({ children }: { children: ReactNode }) {
  // ----- Load once from the browser -----
  const [details, setDetails] = useState<SavedDetails>(() => readJson<SavedDetails>(STORAGE_KEYS.details) ?? {});
  const [clients, setClients] = useState<Client[]>(() => readJson<Client[]>(STORAGE_KEYS.clients) ?? []);
  const [invoices, setInvoices] = useState<Invoice[]>(
    () => (readJson<Invoice[]>(STORAGE_KEYS.invoices) ?? []).map(withCurrency)
  );
  const [lastInvoiceNumber, setLastInvoiceNumber] = useState<string | null>(() => storageGet(STORAGE_KEYS.lastInvoice));

  // ----- Save back to the browser whenever something changes -----
  useEffect(() => {
    if (!writeJson(STORAGE_KEYS.details, details)) {
      // Storage is full (usually a very large logo): save everything except the logo
      writeJson(STORAGE_KEYS.details, { ...details, logo: null });
    }
  }, [details]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.clients, clients);
  }, [clients]);

  useEffect(() => {
    writeJson(STORAGE_KEYS.invoices, invoices);
  }, [invoices]);

  useEffect(() => {
    if (lastInvoiceNumber) {
      storageSet(STORAGE_KEYS.lastInvoice, lastInvoiceNumber);
    } else {
      storageRemove(STORAGE_KEYS.lastInvoice);
    }
  }, [lastInvoiceNumber]);

  // ----- Business details -----
  // Merge changes into the saved details, e.g. updateDetails({ "seller-name": "Acme" })
  const updateDetails = useCallback((changes: Partial<SavedDetails>) => {
    setDetails((current) => ({ ...current, ...changes }));
  }, []);

  // ----- Clients (one list, sorted A–Z) -----
  const sortedClients = useMemo(() => sortByName(clients), [clients]);

  const findClient = useCallback(
    (id: string | null) => clients.find((client) => client.id === id) ?? null,
    [clients]
  );

  // Add a new client, or update an existing one: first by id (when editing), then by name
  // (so the same client is never saved twice). Returns the client.
  const upsertClient = useCallback((data: ClientData, id: string | null): Client => {
    const existing = (id ? clients.find((item) => item.id === id) : undefined) ??
      clients.find((item) => item.name.toLowerCase() === data.name.toLowerCase());

    if (existing) {
      const updated: Client = { ...existing, ...data };
      setClients(clients.map((item) => (item.id === existing.id ? updated : item)));
      return updated;
    }
    const created: Client = { id: makeId(), ...data };
    setClients([...clients, created]);
    return created;
  }, [clients]);

  const deleteClient = useCallback((id: string) => {
    setClients((current) => current.filter((client) => client.id !== id));
  }, []);

  // ----- Invoices -----
  const findInvoice = useCallback(
    (id: string | null) => invoices.find((invoice) => invoice.id === id) ?? null,
    [invoices]
  );

  // Add an invoice, or update it if the same number was saved before
  // (its id and Paid / Outstanding status are kept). Returns the saved invoice.
  const saveInvoice = useCallback((record: InvoiceRecord): Invoice => {
    const existing = invoices.find((item) => item.number === record.number);
    if (existing) {
      const updated: Invoice = { ...existing, ...record, id: existing.id, status: existing.status };
      setInvoices(invoices.map((item) => (item.id === existing.id ? updated : item)));
      return updated;
    }
    const created: Invoice = { id: makeId(), status: "outstanding", ...record };
    setInvoices([...invoices, created]);
    return created;
  }, [invoices]);

  const setInvoiceStatus = useCallback((id: string, status: InvoiceStatus) => {
    setInvoices((current) => current.map((invoice) => (invoice.id === id ? { ...invoice, status } : invoice)));
  }, []);

  const deleteInvoice = useCallback((id: string) => {
    setInvoices((current) => current.filter((invoice) => invoice.id !== id));
  }, []);

  // ----- Invoice numbers -----
  const getNextInvoiceNumber = useCallback(() => nextInvoiceNumber(lastInvoiceNumber), [lastInvoiceNumber]);

  // After a save / download, so the next invoice gets the next number.
  // Only moves forward (re-downloading an older invoice does not reset the count).
  const rememberInvoiceNumber = useCallback((invoiceNumber: string) => {
    setLastInvoiceNumber((current) =>
      getInvoiceSequence(invoiceNumber) > getInvoiceSequence(current) ? invoiceNumber : current
    );
  }, []);

  // ----- Clear all saved data (Settings → Danger zone) -----
  const clearAllData = useCallback(() => {
    Object.values(STORAGE_KEYS).forEach(storageRemove);
    setDetails({});
    setClients([]);
    setInvoices([]);
    setLastInvoiceNumber(null);
  }, []);

  const value: AppData = {
    details, updateDetails,
    clients: sortedClients, findClient, upsertClient, deleteClient,
    invoices, findInvoice, saveInvoice, setInvoiceStatus, deleteInvoice,
    lastInvoiceNumber, getNextInvoiceNumber, rememberInvoiceNumber,
    clearAllData
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

// Hook used by every page and component
export function useAppData(): AppData {
  const data = useContext(AppDataContext);
  if (!data) {
    throw new Error("useAppData must be used inside <AppDataProvider>");
  }
  return data;
}
