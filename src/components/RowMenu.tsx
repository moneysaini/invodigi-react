// ===== "⋮" Menu for one row =====
// Shows a small pop-up list of actions under the button. Closes when an action is
// chosen or when clicking anywhere else on the page.
import { useEffect, useRef, useState } from "react";

export interface MenuAction {
  label: string;
  onClick: () => void;
  danger?: boolean;   // shown in red (e.g. Delete)
}

interface RowMenuProps {
  label: string;      // screen-reader label for the "⋮" button
  actions: MenuAction[];
}

export default function RowMenu({ label, actions }: RowMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  // Close when clicking outside the menu
  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function handleClick(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [open]);

  return (
    // stopPropagation: clicking the menu must not also open the invoice row
    <div className="row-menu-wrapper" ref={wrapperRef} onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        className="row-menu-button"
        title="More actions"
        aria-label={label}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ⋮
      </button>

      {open && (
        <div className="row-menu" role="menu">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={action.danger ? "danger" : undefined}
              onClick={() => {
                setOpen(false);
                action.onClick();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
