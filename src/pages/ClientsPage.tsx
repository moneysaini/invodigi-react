// ===== Clients Page =====
// Add, edit and delete saved clients.
// "New Invoice" starts an invoice with that client in Bill To.
import { useEffect, useState } from "react";
import type { ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useAppData } from "../context/AppDataContext.tsx";
import { TAX_ID_LABEL, checkEmail, checkPhone, checkRequired, checkTaxId } from "../lib/validation.ts";
import { Field } from "../components/FormFields.tsx";
import useDocumentTitle from "../hooks/useDocumentTitle.ts";
import type { Client, ClientData } from "../types.ts";

type ClientKey = keyof ClientData;
type ClientErrors = Partial<Record<ClientKey, string>>;

const EMPTY_CLIENT: ClientData = { name: "", address: "", email: "", phone: "", taxId: "" };

// Checks for the form (same rules as Bill To on an invoice)
const CHECKS: Record<ClientKey, (value: string) => string> = {
  name: checkRequired("Client name"),
  address: checkRequired("Client address"),
  email: checkEmail,
  phone: checkPhone,
  taxId: checkTaxId
};

// The open form: which client is being edited (null = adding a new one) and its values
interface EditingState {
  id: string | null;
  values: ClientData;
}

export default function ClientsPage() {
  useDocumentTitle("Clients");
  const navigate = useNavigate();
  const { clients, upsertClient, deleteClient } = useAppData();

  const [editing, setEditing] = useState<EditingState | null>(null); // null = form hidden
  const [errors, setErrors] = useState<ClientErrors>({});
  // Changes every time the form is opened, so the cursor goes to "Client Name"
  const [formOpenedAt, setFormOpenedAt] = useState(0);

  // Put the cursor in "Client Name" when the form opens
  useEffect(() => {
    if (formOpenedAt) {
      document.getElementById("cf-name")?.focus();
    }
  }, [formOpenedAt]);

  function openForm(client: Client | null) {
    setErrors({});
    setEditing({
      id: client ? client.id : null,
      values: client
        ? { name: client.name, address: client.address, email: client.email, phone: client.phone, taxId: client.taxId }
        : { ...EMPTY_CLIENT }
    });
    setFormOpenedAt(Date.now());
  }

  // Check every field. Returns the error messages ({} when everything is fine)
  function validate(values: ClientData): ClientErrors {
    const found: ClientErrors = {};
    (Object.keys(CHECKS) as ClientKey[]).forEach((key) => {
      const message = CHECKS[key](values[key].trim());
      if (message) {
        found[key] = message;
      }
    });
    return found;
  }

  function changeValue(key: ClientKey, value: string) {
    if (!editing) {
      return;
    }
    const values = { ...editing.values, [key]: value };
    setEditing({ ...editing, values });
    // While errors are showing, re-check as the user types so they disappear once fixed
    if (Object.keys(errors).length) {
      const fresh = validate(values);
      const stillShown: ClientErrors = {};
      (Object.keys(errors) as ClientKey[]).forEach((field) => {
        if (fresh[field]) {
          stillShown[field] = fresh[field];
        }
      });
      setErrors(stillShown);
    }
  }

  function saveForm() {
    if (!editing) {
      return;
    }
    const values: ClientData = { ...EMPTY_CLIENT };
    (Object.keys(EMPTY_CLIENT) as ClientKey[]).forEach((key) => {
      values[key] = editing.values[key].trim();
    });
    const found = validate(values);

    // Don't let the form silently overwrite a different client with the same name
    const sameName = clients.find(
      (client) => client.name.toLowerCase() === values.name.toLowerCase() && client.id !== editing.id
    );
    if (!found.name && sameName) {
      found.name = "A client with this name already exists – use Edit to change it";
    }

    setErrors(found);
    if (Object.keys(found).length === 0) {
      upsertClient(values, editing.id);
      setEditing(null);
    }
  }

  function removeClient(client: Client) {
    if (window.confirm("Delete " + client.name + " from your saved clients?")) {
      if (editing && editing.id === client.id) {
        setEditing(null);
      }
      deleteClient(client.id);
    }
  }

  // Props for one form field
  const fieldProps = (key: ClientKey, values: ClientData) => ({
    value: values[key],
    error: errors[key],
    onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => changeValue(key, event.target.value)
  });

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clients</h1>
          <p className="page-subtitle">
            Save your regular clients, then pick them in Bill To on a new invoice.
          </p>
        </div>
        <button type="button" className="button-outline" onClick={() => openForm(null)}>+ Add Client</button>
      </div>

      <section className="card list-card">
        {/* ===== Add / Edit form ===== */}
        {editing && (
          <div className="client-form">
            <h2 className="section-heading">{editing.id ? "Edit Client" : "New Client"}</h2>
            <div className="client-form-grid">
              <div>
                <Field id="cf-name" label="Client Name" {...fieldProps("name", editing.values)} />
                <Field id="cf-address" label="Address" multiline {...fieldProps("address", editing.values)} />
              </div>
              <div>
                <Field id="cf-email" label="Email" type="email" {...fieldProps("email", editing.values)} />
                <Field id="cf-phone" label="Phone Number" type="tel" {...fieldProps("phone", editing.values)} />
                <Field id="cf-abn" label={TAX_ID_LABEL} {...fieldProps("taxId", editing.values)} />
              </div>
            </div>
            <div className="client-form-buttons">
              <button type="button" className="text-button" onClick={() => setEditing(null)}>Cancel</button>
              <button type="button" className="button-solid" onClick={saveForm}>Save Client</button>
            </div>
          </div>
        )}

        {/* ===== List ===== */}
        {clients.length > 0 ? (
          // "client-list": shown as stacked cards on small screens (see styles.css)
          <table className="client-list">
            <thead>
              <tr>
                <th>Client</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Tax ID</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {clients.map((client) => (
                <tr key={client.id}>
                  <td>
                    <strong>{client.name}</strong>
                    <div className="client-address">{(client.address || "").replace(/\s*\n\s*/g, ", ")}</div>
                  </td>
                  {/* data-label: small label shown before the value on small screens */}
                  <td data-label="Email">{client.email || "–"}</td>
                  <td data-label="Phone">{client.phone || "–"}</td>
                  <td data-label="Tax ID">{client.taxId || "–"}</td>
                  <td className="client-actions">
                    <button
                      type="button"
                      className="link-button"
                      title={"New invoice for " + client.name}
                      onClick={() => navigate("/invoice?client=" + encodeURIComponent(client.id))}
                    >
                      New Invoice
                    </button>
                    <button type="button" className="link-button" title={"Edit " + client.name} onClick={() => openForm(client)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="remove-row"
                      title={"Delete " + client.name}
                      aria-label={"Delete " + client.name}
                      onClick={() => removeClient(client)}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="clients-empty">
            No saved clients yet. Click <strong>+ Add Client</strong> to add your first one.
          </p>
        )}
      </section>
    </main>
  );
}
