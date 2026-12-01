// Vite build settings: React support (JSX, fast refresh while developing)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()]
});
