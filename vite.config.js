import { defineConfig } from "vite";
import paper from "./portfolio/vite-plugin.js";

export default defineConfig({
  appType: "mpa",
  // Vite's own default now starts at Safari 16.4, which would drop older iPhones.
  // esbuild, not the default Lightning CSS, which rewrites rules for these old browsers.
  build: { target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"], cssMinify: "esbuild" },
  plugins: [paper()],
});
