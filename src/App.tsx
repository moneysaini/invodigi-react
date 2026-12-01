// ===== App: top menu, page for the current address, footer =====
//   /          → Invoices (home)
//   /invoice   → Create / Edit Invoice
//   /clients   → Clients
//   /settings  → Settings
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AppDataProvider } from "./context/AppDataContext.tsx";
import Navbar from "./components/Navbar.tsx";
import Footer from "./components/Footer.tsx";
import InvoicesPage from "./pages/InvoicesPage.tsx";
import InvoicePage from "./pages/InvoicePage.tsx";
import ClientsPage from "./pages/ClientsPage.tsx";
import SettingsPage from "./pages/SettingsPage.tsx";

export default function App() {
  return (
    <AppDataProvider>
      <BrowserRouter>
        <Navbar />
        <Routes>
          <Route path="/" element={<InvoicesPage />} />
          <Route path="/invoice" element={<InvoicePage />} />
          <Route path="/clients" element={<ClientsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          {/* Unknown address → home */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer />
      </BrowserRouter>
    </AppDataProvider>
  );
}
