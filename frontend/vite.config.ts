import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// In development the API runs on :4000; in Docker nginx proxies /api and /socket.io.
const target = process.env.API_URL ?? "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": target,
      "/socket.io": { target, ws: true },
    },
  },
});
