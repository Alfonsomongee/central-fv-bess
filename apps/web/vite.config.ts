import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { basisWithoutEvalPlugin } from "./src/build/basisWithoutEval";
import { criticalHeadTags } from "./src/build/criticalStyle";
import { normalizeSiteUrl } from "./src/siteConfig";

// Vite 7 with Rollup and esbuild in WASM (ADR 0008): see pnpm-workspace.yaml overrides.
export default defineConfig({
  plugins: [
    react(),
    basisWithoutEvalPlugin(),
    {
      name: "vega-critical-style",
      transformIndexHtml: {
        order: "post",
        handler(_html, ctx) {
          const fonts = ctx.bundle
            ? Object.keys(ctx.bundle).filter((name) => /^assets\/archivo-.*\.woff2$/.test(name))
            : [];
          return criticalHeadTags(normalizeSiteUrl(process.env.VITE_SITE_URL), fonts);
        },
      },
    },
  ],
  // One copy of three: its add-ons ask for "three", and the scene runs on the WebGPU build.
  resolve: { alias: [{ find: /^three$/, replacement: "three/webgpu" }] },
  server: { port: 5173, strictPort: true },
  build: {
    target: "es2022",
    // The three.js chunk (~750 kB raw) cannot be split further; the real limit is budget.json.
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        // three.js changes rarely: its own chunk keeps it cached across app deploys.
        manualChunks: { three: ["three/webgpu", "three/tsl"] },
      },
    },
  },
});
