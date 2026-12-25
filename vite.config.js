import { defineConfig } from "vite";
import paper from "./portfolio/vite-plugin.js";

export default defineConfig({
  appType: "mpa",
  plugins: [paper()],
});
