// Sets the browser tab title, e.g. "Invoices · InvoDigi"
import { useEffect } from "react";

export default function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title + " · InvoDigi";
  }, [title]);
}
