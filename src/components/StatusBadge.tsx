// ===== Paid / Outstanding / Overdue label =====
import type { DisplayStatus } from "../types.ts";

export default function StatusBadge({ status }: { status: DisplayStatus }) {
  const label = status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={"status status-" + status}>{label}</span>;
}
