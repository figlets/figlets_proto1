import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { aliases, excludeFromPrebundle } from "../../vite.aliases.ts";

const page = (f: string) => fileURLToPath(new URL(f, import.meta.url));

export default defineConfig({
  plugins: [react()],
  base: "./",
  worker: { format: "es" },
  resolve: { dedupe: ["three", "react", "react-dom"], alias: aliases },
  optimizeDeps: { exclude: excludeFromPrebundle },
  // the session page, the study view (every session, from the study index) and the batch job that builds it
  build: { rollupOptions: { input: { index: page("index.html"), study: page("study.html"), batch: page("batch.html") } } },
});
