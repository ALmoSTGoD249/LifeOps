import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  base: "/lifeops/",
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      "/api": "http://localhost:8000",
      "/lifeops/api": { target: "http://localhost:8000", rewrite: (p) => p.replace(/^\/lifeops/, "") },
    },
  },
});
