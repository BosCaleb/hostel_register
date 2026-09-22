import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// `npm run dev` runs Vite on :5173 and the API server on :3000; the proxy makes
// them look like one origin, which is how Floot serves the app.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/_api": "http://localhost:3000",
      "/_realtime": { target: "ws://localhost:3000", ws: true },
    },
  },
  build: { outDir: "dist" },
});
