import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: "./",
  plugins: [react()],
  build: {
    outDir: "bundle",
    emptyOutDir: true,
    sourcemap: false,
    target: "es2022",
    rollupOptions: {
      external: ["/static/anna-apps/_sdk/latest/index.js"]
    }
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"]
  }
});
