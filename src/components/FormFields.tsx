// ===== Form Fields with Error Messages =====
// A label, an input (or textarea), and a red message under it when there is an error.
import type { ChangeEvent, InputHTMLAttributes } from "react";

type TextChange = (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;

interface FieldProps {
  id: string;
  label: string;
  value: string;
  onChange: TextChange;
  onBlur?: () => void;
  error?: string;
  type?: string;          // input type (text, email, tel, date…)
  placeholder?: string;
  multiline?: boolean;    // true = textarea (e.g. address, notes)
}

// Normal field: label above, input or textarea, error below
export function Field({ id, label, error, multiline = false, type = "text", ...rest }: FieldProps) {
  const className = error ? "invalid" : undefined;
  return (
    <>
      <label htmlFor={id}>{label}</label>
      {multiline
        ? <textarea id={id} className={className} {...rest} />
        : <input id={id} type={type} className={className} {...rest} />}
      {error && <div className="field-error">{error}</div>}
    </>
  );
}

// Dropdown field: label above, select, error below (e.g. State, Place of Supply)
interface SelectFieldProps {
  id: string;
  label: string;
  value: string;
  onChange: (event: ChangeEvent<HTMLSelectElement>) => void;
  onBlur?: () => void;
  error?: string;
  placeholder: string;                           // first, empty option, e.g. "Choose a state…"
  options: { value: string; label: string }[];
}

export function SelectField({ id, label, error, placeholder, options, ...rest }: SelectFieldProps) {
  return (
    <>
      <label htmlFor={id}>{label}</label>
      <select id={id} className={error ? "invalid" : undefined} {...rest}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
      {error && <div className="field-error">{error}</div>}
    </>
  );
}

// Invoice header field: label and input on one line, error under the whole row
export function MetaField({ id, label, error, type = "text", ...rest }: Omit<FieldProps, "multiline">) {
  return (
    <>
      <div className="meta-row">
        <label htmlFor={id}>{label}</label>
        <input id={id} type={type} className={error ? "invalid" : undefined} {...rest} />
      </div>
      {error && <div className="field-error">{error}</div>}
    </>
  );
}

// Input inside a table cell (line items), error under it
export function CellInput({ error, className = "", ...inputProps }: InputHTMLAttributes<HTMLInputElement> & { error?: string }) {
  return (
    <>
      <input className={className + (error ? " invalid" : "")} {...inputProps} />
      {error && <div className="field-error">{error}</div>}
    </>
  );
}
