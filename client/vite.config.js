import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The client runs on :5173 and proxies /api to the Express server on :4000,
// so image URLs like /api/image?... just work without CORS fuss.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
    },
  },
});
