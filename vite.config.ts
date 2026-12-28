import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  server: {
    port: 8035,
    host: "127.0.0.1",
    strictPort: true,
  },
  preview: {
    port: 8035,
    host: "127.0.0.1",
    strictPort: true,
  },
  build: {
    outDir: "dist",
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
});
