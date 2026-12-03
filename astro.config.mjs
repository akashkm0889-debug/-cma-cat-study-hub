
import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";

const site = "https://akashkm0889-debug.github.io";
const base = "/-cma-cat-study-hub";

export default defineConfig({
  site,
  base,
  integrations: [react(), sitemap()],
  output: "static",
});
