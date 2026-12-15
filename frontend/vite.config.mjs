import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const frontendRoot = dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: frontendRoot,
  plugins: [vue()],
  resolve: {
    alias: {
      "@": resolve(frontendRoot, "src")
    }
  },
  css: {
    postcss: { plugins: [] }
  },
  build: {
    outDir: "dist",
    emptyOutDir: true
  },
  server: {
    host: "localhost",
    port: 5173,
    proxy: {
      "/api": "http://localhost:3000"
    }
  }
});
