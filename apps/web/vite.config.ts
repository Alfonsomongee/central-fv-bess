import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { basisWithoutEvalPlugin } from "./src/build/basisWithoutEval";
import { routeHtmlPlugin } from "./src/build/routeHtml";
import { normalizeSiteUrl } from "./src/siteConfig";

// Vite 7 with Rollup and esbuild in WASM (ADR 0008): see pnpm-workspace.yaml overrides.
export default defineConfig({
  plugins: [react(), basisWithoutEvalPlugin(), routeHtmlPlugin(normalizeSiteUrl(process.env.VITE_SITE_URL))],
  // One copy of three: its add-ons ask for "three", and the scene runs on the WebGPU build.
  resolve: { alias: [{ find: /^three$/, replacement: "three/webgpu" }] },
  server: { port: 5173, strictPort: true },
  build: {
    target: "es2022",
    // The three.js chunk (~867 kB raw) cannot be split further; the real limit is budget.json.
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        // three.js changes rarely: its own chunk keeps it cached across app deploys.
        manualChunks: { three: ["three/webgpu", "three/tsl"] },
      },
    },
  },
});
