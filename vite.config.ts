import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Draften ships two ways from one codebase:
//   • as a WEBSITE on GitHub Pages (a /Draften/ project subpath), and
//   • as a NATIVE desktop app via Tauri (assets loaded relative from the shell).
// The base path differs between the two, so it's env-driven:
//   DEPLOY_TARGET=pages → "/Draften/app/"  (landing site is at /Draften/, app under /app)
//   default             → "./"             (Tauri + local dev)
const base = process.env.DEPLOY_TARGET === "pages" ? "/Draften/app/" : "./";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@draften/pdf-vectors": fileURLToPath(new URL("./packages/pdf-vectors/src/index.ts", import.meta.url)),
    },
  },
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      // don't watch the Rust side from Vite — Tauri owns that
      ignored: ["**/src-tauri/**"],
    },
  },
  base,
  build: {
    target: "esnext",
    outDir: "dist",
    // Split the big, stable vendor libraries into their own long-cacheable
    // chunks so the app chunk stays small and a code change doesn't bust the
    // vendor cache. Excalidraw (the canvas) and the mermaid/cytoscape diagram
    // engine are the heavy ones; React is tiny but shared by everything.
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          // Excalidraw bundles mermaid/cytoscape internally, so they must stay in
          // ONE chunk (splitting them makes a circular import). This is the heavy
          // canvas vendor bundle; keeping it separate lets it cache across deploys.
          if (
            id.includes("@excalidraw") || id.includes("mermaid") || id.includes("cytoscape") ||
            id.includes("dagre") || id.includes("cose-base") || id.includes("layout-base") ||
            id.includes("khroma") || id.includes("d3")
          ) return "vendor-canvas";
          if (id.includes("katex")) return "vendor-katex";
        },
      },
    },
    chunkSizeWarningLimit: 900,
  },
});
