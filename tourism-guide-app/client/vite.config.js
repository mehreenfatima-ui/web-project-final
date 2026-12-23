import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// In development, requests to /api are forwarded to the Express server (no CORS trouble)
export default defineConfig({
  plugins: [react()],
  // The AI model for picture search runs in a Web Worker, which needs the modern ("es") worker format
  worker: { format: "es" },
  server: { proxy: { "/api": "http://localhost:5000", "/pics": "http://localhost:5000" } },
});
