import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { aliases, excludeFromPrebundle } from "../../vite.aliases.ts";

export default defineConfig({
  plugins: [react()],
  base: "./",
  worker: { format: "es" },
  resolve: { dedupe: ["three", "react", "react-dom"], alias: aliases },
  optimizeDeps: { exclude: excludeFromPrebundle },
});
