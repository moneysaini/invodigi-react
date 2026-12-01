// ===== Top Menu (every page) =====
// Brand (left), Invoices / Clients / Settings (middle), New Invoice (right)
import { Link, NavLink } from "react-router-dom";
import { useAppData } from "../context/AppDataContext.tsx";

export default function Navbar() {
  const { invoices, clients } = useAppData();

  // NavLink adds the "active" class to the current page's link
  const linkClass = ({ isActive }: { isActive: boolean }) => "nav-link" + (isActive ? " active" : "");

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link className="brand" to="/" aria-label="InvoDigi – home">
          <img className="brand-mark" src="/logo-icon.svg" alt="" width="34" height="34" />
          <span>
            <span className="brand-name">InvoDigi</span>
            <span className="brand-tagline">Simple, professional invoicing</span>
          </span>
        </Link>

        <nav className="nav-links" aria-label="Main menu">
          <NavLink className={linkClass} to="/" end>
            Invoices <NavCount count={invoices.length} />
          </NavLink>
          <NavLink className={linkClass} to="/clients">
            Clients <NavCount count={clients.length} />
          </NavLink>
          <NavLink className={linkClass} to="/settings">Settings</NavLink>
        </nav>

        <div className="navbar-right">
          {/* "fresh" makes the invoice page start a brand-new invoice, even if it is already open */}
          <Link className="button-solid" to="/invoice" state={{ fresh: Date.now() }}>+ New Invoice</Link>
        </div>
      </div>
    </header>
  );
}

// Small count bubble, e.g. "Invoices 3" (hidden when 0)
function NavCount({ count }: { count: number }) {
  return count ? <span className="nav-count">{count}</span> : null;
}
