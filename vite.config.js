import { defineConfig } from "vite";
import paper from "./portfolio/vite-plugin.js";

export default defineConfig({
  appType: "mpa",
  // Vite 8 defaults would drop Safari below 16.4 and rewrite CSS rules, so both stay as before.
  build: {
    target: ["es2020", "edge88", "firefox78", "chrome87", "safari14"],
    cssMinify: "esbuild",
  },
  plugins: [paper()],
});
